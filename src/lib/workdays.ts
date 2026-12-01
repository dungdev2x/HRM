import 'server-only';
import { getPool, query, type Queryable } from './db';

/**
 * Tien ich tinh ngay lam viec.
 * Quy uoc: ngay lam viec = Thu 2 -> Thu 6 (co the cau hinh them Thu 7 qua tham so), tru ngay le.
 */

export function parseDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Thu trong tuan theo quy uoc 1 = Thu 2 ... 7 = Chu nhat */
export function isoWeekday(date: Date): number {
  const d = date.getUTCDay();
  return d === 0 ? 7 : d;
}

/** Liet ke tung ngay trong khoang [start, end] */
export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  const cur = parseDate(start);
  const last = parseDate(end);
  while (cur <= last) {
    out.push(formatISODate(cur));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/** Ngay dau / cuoi thang */
export function monthRange(year: number, month: number): { start: string; end: string } {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return { start: formatISODate(start), end: formatISODate(end) };
}

/** Lay tap ngay le (YYYY-MM-DD) trong khoang, gom ca ngay le lap lai hang nam */
export async function getHolidaySet(start: string, end: string, conn: Queryable = getPool()): Promise<Set<string>> {
  const rows = await query<{ holiday_date: string; is_recurring: boolean }>(
    'SELECT holiday_date, is_recurring FROM holidays WHERE (holiday_date BETWEEN ? AND ?) OR is_recurring = 1',
    [start, end],
    conn,
  );
  const set = new Set<string>();
  const startYear = Number(start.slice(0, 4));
  const endYear = Number(end.slice(0, 4));
  for (const r of rows) {
    if (r.is_recurring) {
      for (let y = startYear; y <= endYear; y++) {
        const d = `${y}${r.holiday_date.slice(4, 10)}`;
        if (d >= start && d <= end) set.add(d);
      }
    } else {
      set.add(r.holiday_date.slice(0, 10));
    }
  }
  return set;
}

export interface WorkdayOptions {
  /** Cac thu lam viec (mac dinh 1..5) */
  workWeekdays?: number[];
  holidays?: Set<string>;
}

/** Danh sach ngay lam viec trong khoang */
export function listWorkingDays(start: string, end: string, opts: WorkdayOptions = {}): string[] {
  const weekdays = opts.workWeekdays ?? [1, 2, 3, 4, 5];
  return eachDate(start, end).filter((d) => weekdays.includes(isoWeekday(parseDate(d))) && !opts.holidays?.has(d));
}

/** Dem so ngay lam viec trong khoang (tu doc ngay le tu DB) */
export async function countWorkingDays(start: string, end: string, workWeekdays?: number[]): Promise<number> {
  const holidays = await getHolidaySet(start, end);
  return listWorkingDays(start, end, { workWeekdays, holidays }).length;
}
