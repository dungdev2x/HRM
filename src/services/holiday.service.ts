import 'server-only';
import { deleteRow, insertRow, query, queryOne, updateRow, WhereBuilder } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import type { Holiday } from '@/types';
import type { HolidayInput } from '@/validations/attendance';

export async function listHolidays(filter: { year?: string; search?: string } = {}): Promise<Holiday[]> {
  const w = new WhereBuilder();
  w.like(['name'], filter.search);
  if (filter.year) w.raw('(YEAR(holiday_date) = ? OR is_recurring = 1)', Number(filter.year));
  return query<Holiday>(`SELECT * FROM holidays ${w.sql()} ORDER BY holiday_date`, w.params);
}

export async function getHoliday(id: number): Promise<Holiday> {
  const row = await queryOne<Holiday>('SELECT * FROM holidays WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Ngày lễ');
  return row;
}

export async function createHoliday(input: HolidayInput): Promise<number> {
  return insertRow('holidays', { ...input });
}

export async function updateHoliday(id: number, input: HolidayInput): Promise<void> {
  await getHoliday(id);
  await updateRow('holidays', id, { ...input });
}

export async function deleteHoliday(id: number): Promise<void> {
  await getHoliday(id);
  await deleteRow('holidays', id);
}

/** Ngay le co dinh theo duong lich (Bo luat Lao dong 2019, Dieu 112) */
export interface FixedHolidayTemplate {
  month: number;
  day: number;
  name: string;
}

export const FIXED_SOLAR_HOLIDAYS: FixedHolidayTemplate[] = [
  { month: 1, day: 1, name: 'Tết Dương lịch' },
  { month: 4, day: 30, name: 'Ngày Giải phóng miền Nam' },
  { month: 5, day: 1, name: 'Ngày Quốc tế Lao động' },
  { month: 9, day: 2, name: 'Quốc khánh' },
];

export interface GenerateHolidaysResult {
  created: number;
  skipped: number;
}

/**
 * Tao cac ngay le co dinh cho 1 nam: 01/01, 30/04, 01/05, 02/09 va 1 ngay lien ke Quoc khanh.
 * Ngay lien ke mac dinh la 01/09; neu 01/09 roi vao Chu nhat thi lay 03/09
 * (HR co the sua lai theo thong bao chinh thuc hang nam).
 * Tet Am lich va Gio To Hung Vuong phu thuoc am lich nen phai nhap tay.
 */
export async function generateFixedHolidays(year: number): Promise<GenerateHolidaysResult> {
  const templates: FixedHolidayTemplate[] = [...FIXED_SOLAR_HOLIDAYS];
  const sep1 = new Date(Date.UTC(year, 8, 1)).getUTCDay();
  templates.push(
    sep1 === 0
      ? { month: 9, day: 3, name: 'Nghỉ lễ Quốc khánh (ngày liền kề)' }
      : { month: 9, day: 1, name: 'Nghỉ lễ Quốc khánh (ngày liền kề)' },
  );
  let created = 0;
  let skipped = 0;
  for (const t of templates) {
    const date = `${year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
    const exists = await queryOne<{ id: number }>('SELECT id FROM holidays WHERE holiday_date = ?', [date]);
    if (exists) {
      skipped++;
      continue;
    }
    await insertRow('holidays', { name: t.name, holiday_date: date, is_paid: true, is_recurring: false, description: 'Tạo tự động' });
    created++;
  }
  return { created, skipped };
}
