import 'server-only';
import { execute, getPool, insertRow, query, queryScalar, transaction, type Queryable } from '@/lib/db';
import { AppError, ForbiddenError } from '@/lib/errors';
import { can } from '@/lib/permissions';
import { getAccessScope, getSubordinateIds } from '@/lib/scope';
import { formatISODate, getHolidaySet, isoWeekday, parseDate } from '@/lib/workdays';
import type { SessionUser } from '@/types';
import type {
  ScheduleCell,
  ScheduleCellRef,
  ScheduleEmployee,
  ScheduleShift,
  WeekSchedule,
} from '@/types/schedule';

/**
 * LICH CA KEO-THA (theo tuan)
 * - O lich = ca hieu luc cua nhan vien trong ngay:
 *   override (shift_assignments.is_override = 1, dung 1 ngay) > phan ca co dinh khop thu > ca mac dinh (ngay lam viec).
 * - Thao tac keo-tha chi tao / xoa "override" 1 ngay; phan ca co dinh sua o trang Phan ca.
 */

/** Bang mau du phong khi ca chua co mau */
const FALLBACK_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const DEFAULT_WORK_WEEKDAYS = [1, 2, 3, 4, 5];

const cellKey = (employeeId: number, date: string): string => `${employeeId}|${date}`;

/** Thu 2 cua tuan chua ngay bat ky */
export function weekStartOf(date: string): string {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() - (isoWeekday(d) - 1));
  return formatISODate(d);
}

export function addDaysISO(date: string, days: number): string {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return formatISODate(d);
}

const isValidDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDate(s).getTime());

/* ------------------------------ Khoa cong ------------------------------ */

let lockTableExists: boolean | null = null;

/** Doc truc tiep bang attendance_locks (neu co) - tra ve cac thang da khoa dang 'YYYY-MM' */
async function lockedMonths(dates: string[], conn: Queryable = getPool()): Promise<Set<string>> {
  if (lockTableExists === null) {
    const n = await queryScalar<number>(
      "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_locks'",
      [],
      conn,
    );
    lockTableExists = Number(n ?? 0) > 0;
  }
  if (!lockTableExists) return new Set();
  const months = Array.from(new Set(dates.map((d) => d.slice(0, 7))));
  if (months.length === 0) return new Set();
  const rows = await query<{ ym: string }>(
    `SELECT CONCAT(year, '-', LPAD(month, 2, '0')) AS ym FROM attendance_locks
     WHERE CONCAT(year, '-', LPAD(month, 2, '0')) IN (${months.map(() => '?').join(',')})`,
    months,
    conn,
  );
  return new Set(rows.map((r) => r.ym));
}

async function assertUnlocked(dates: string[], conn?: Queryable): Promise<void> {
  const locked = await lockedMonths(dates, conn);
  const hit = dates.find((d) => locked.has(d.slice(0, 7)));
  if (hit) {
    const [y, m] = hit.split('-');
    throw new AppError(`Tháng ${Number(m)}/${y} đã khóa công, không thể thay đổi lịch ca`, 409);
  }
}

/* ------------------------------ Pham vi ------------------------------ */

/**
 * Nhan vien duoc xem tren lich:
 * - manage / view_all: tat ca (null)
 * - con lai: ban than + nhan vien cap duoi (quan ly co quyen xem phan ca)
 */
async function visibleEmployeeIds(user: SessionUser): Promise<number[] | null> {
  const scope = await getAccessScope(user, 'shifts');
  if (scope.kind === 'all') return null;
  if (scope.kind === 'team') return scope.employeeIds;
  if (!user.employee_id) return [];
  const subs = await getSubordinateIds(user.employee_id);
  return Array.from(new Set([user.employee_id, ...subs]));
}

function canEdit(user: SessionUser): boolean {
  return can(user.role, 'shifts', 'manage');
}

/* ------------------------------ Doc lich tuan ------------------------------ */

export interface WeekScheduleFilter {
  week?: string;
  department_id?: number;
  search?: string;
}

interface AssignmentRow {
  employee_id: number;
  shift_id: number | null;
  effective_from: string;
  effective_to: string | null;
  weekdays: string;
  is_override: boolean;
}

export async function getWeekSchedule(user: SessionUser, filter: WeekScheduleFilter = {}): Promise<WeekSchedule> {
  const weekStart = weekStartOf(filter.week && isValidDate(filter.week) ? filter.week : formatISODate(new Date()));
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));
  const weekEnd = days[6];

  // Nhan vien
  const allowed = await visibleEmployeeIds(user);
  const where: string[] = [
    'e.deleted_at IS NULL',
    "e.status NOT IN ('resigned','terminated')",
    'e.hire_date <= ?',
  ];
  const params: (string | number)[] = [weekEnd];
  if (allowed) {
    if (allowed.length === 0) where.push('1 = 0');
    else {
      where.push(`e.id IN (${allowed.map(() => '?').join(',')})`);
      params.push(...allowed);
    }
  }
  if (filter.department_id) {
    where.push('e.department_id = ?');
    params.push(filter.department_id);
  }
  if (filter.search?.trim()) {
    where.push('(e.full_name LIKE ? OR e.employee_code LIKE ?)');
    params.push(`%${filter.search.trim()}%`, `%${filter.search.trim()}%`);
  }
  const employees = await query<ScheduleEmployee>(
    `SELECT e.id, e.employee_code, e.full_name, d.name AS department_name
     FROM employees e LEFT JOIN departments d ON d.id = e.department_id
     WHERE ${where.join(' AND ')}
     ORDER BY d.name, e.full_name LIMIT 300`,
    params,
  );

  // Ca lam viec dang hoat dong
  const shiftRows = await query<Omit<ScheduleShift, 'color'> & { color: string | null; is_default: boolean }>(
    `SELECT id, code, name, color, start_time, end_time, work_hours, is_default FROM work_shifts
     WHERE is_active = 1 ORDER BY is_default DESC, start_time`,
  );
  const shifts: ScheduleShift[] = shiftRows.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    color: s.color || FALLBACK_COLORS[(s.id - 1) % FALLBACK_COLORS.length],
    start_time: s.start_time,
    end_time: s.end_time,
    work_hours: Number(s.work_hours),
  }));
  const defaultShift = shiftRows.find((s) => s.is_default) ?? shiftRows[0] ?? null;
  const activeShiftIds = new Set(shifts.map((s) => s.id));

  const empIds = employees.map((e) => e.id);
  const cells: Record<string, ScheduleCell> = {};
  const leaves: Record<string, string> = {};
  if (empIds.length > 0) {
    const inList = empIds.map(() => '?').join(',');
    const assignments = await query<AssignmentRow>(
      `SELECT employee_id, shift_id, effective_from, effective_to, weekdays, is_override FROM shift_assignments
       WHERE employee_id IN (${inList}) AND effective_from <= ? AND (effective_to IS NULL OR effective_to >= ?)
       ORDER BY is_override DESC, effective_from DESC, id DESC`,
      [...empIds, weekEnd, weekStart],
    );
    const byEmp = new Map<number, AssignmentRow[]>();
    for (const a of assignments) {
      const list = byEmp.get(a.employee_id) ?? [];
      list.push(a);
      byEmp.set(a.employee_id, list);
    }
    for (const e of employees) {
      const list = byEmp.get(e.id) ?? [];
      const hasRecurring = list.some((a) => !a.is_override);
      for (const date of days) {
        const wd = isoWeekday(parseDate(date));
        const match = list.find(
          (a) =>
            (a.shift_id === null ? Boolean(a.is_override) : activeShiftIds.has(a.shift_id)) &&
            a.effective_from <= date &&
            (!a.effective_to || a.effective_to >= date) &&
            a.weekdays.split(',').map(Number).includes(wd),
        );
        if (match && match.shift_id === null) {
          cells[cellKey(e.id, date)] = { shift_id: null, source: 'off' };
        } else if (match) {
          cells[cellKey(e.id, date)] = { shift_id: match.shift_id, source: match.is_override ? 'override' : 'recurring' };
        } else if (!hasRecurring && defaultShift && DEFAULT_WORK_WEEKDAYS.includes(wd)) {
          // Chua duoc phan ca: ngay lam viec theo ca mac dinh
          cells[cellKey(e.id, date)] = { shift_id: defaultShift.id, source: 'default' };
        } else {
          cells[cellKey(e.id, date)] = { shift_id: null, source: 'none' };
        }
      }
    }

    // Nghi phep da duyet (chi de hien thi)
    const leaveRows = await query<{ employee_id: number; start_date: string; end_date: string; name: string }>(
      `SELECT lr.employee_id, lr.start_date, lr.end_date, lt.name FROM leave_requests lr
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.status = 'approved' AND lr.employee_id IN (${inList}) AND lr.start_date <= ? AND lr.end_date >= ?`,
      [...empIds, weekEnd, weekStart],
    );
    for (const l of leaveRows) {
      for (const date of days) if (date >= l.start_date && date <= l.end_date) leaves[cellKey(l.employee_id, date)] = l.name;
    }
  }

  const holidaySet = await getHolidaySet(weekStart, weekEnd);
  const holidayNames = await query<{ holiday_date: string; name: string }>(
    'SELECT holiday_date, name FROM holidays WHERE holiday_date BETWEEN ? AND ? OR is_recurring = 1',
    [weekStart, weekEnd],
  );
  const holidays: Record<string, string> = {};
  for (const date of days) {
    if (!holidaySet.has(date)) continue;
    holidays[date] =
      holidayNames.find((h) => h.holiday_date.slice(0, 10) === date || h.holiday_date.slice(5, 10) === date.slice(5))?.name ?? 'Ngày lễ';
  }

  const locked = await lockedMonths(days);
  return {
    week_start: weekStart,
    days,
    employees,
    shifts,
    cells,
    leaves,
    holidays,
    locked_days: days.filter((d) => locked.has(d.slice(0, 7))),
  };
}

/* ------------------------------ Ghi lich ------------------------------ */

export async function assertCanEditEmployees(user: SessionUser, employeeIds: number[]): Promise<void> {
  if (!canEdit(user)) throw new ForbiddenError('Bạn chỉ có quyền xem lịch ca');
  const allowed = await visibleEmployeeIds(user);
  if (allowed && employeeIds.some((id) => !allowed.includes(id))) {
    throw new ForbiddenError('Có nhân viên ngoài phạm vi quản lý của bạn');
  }
}

async function assertShiftActive(shiftId: number, conn: Queryable): Promise<void> {
  const n = await queryScalar<number>('SELECT COUNT(*) FROM work_shifts WHERE id = ? AND is_active = 1', [shiftId], conn);
  if (!Number(n)) throw new AppError('Ca làm việc không tồn tại hoặc đã ngừng sử dụng', 422);
}

/** Gia tri ghi vao o lich: id ca, 'off' (nghi ngay nay) hoac null (xoa dieu chinh, tro ve phan ca co dinh) */
export type ScheduleCellValue = number | 'off' | null;

/** Dat ca / dat nghi / xoa ca dieu chinh 1 ngay cho nhieu o; chay trong transaction */
async function writeOverrides(cellsToSet: ScheduleCellRef[], shiftId: ScheduleCellValue, conn: Queryable): Promise<number> {
  let changed = 0;
  for (const c of cellsToSet) {
    const res = await execute(
      'DELETE FROM shift_assignments WHERE employee_id = ? AND is_override = 1 AND effective_from = ? AND effective_to = ?',
      [c.employee_id, c.date, c.date],
      conn,
    );
    changed += res.affectedRows;
    if (shiftId !== null) {
      await insertRow(
        'shift_assignments',
        {
          employee_id: c.employee_id,
          shift_id: shiftId === 'off' ? null : shiftId,
          effective_from: c.date,
          effective_to: c.date,
          weekdays: String(isoWeekday(parseDate(c.date))),
          is_override: true,
          note: shiftId === 'off' ? 'Nghỉ (điều chỉnh từ lịch ca)' : 'Điều chỉnh từ lịch ca',
        },
        conn,
      );
      changed++;
    }
  }
  return changed;
}

function validateCells(cellsToSet: ScheduleCellRef[]): void {
  if (cellsToSet.length === 0) throw new AppError('Chưa chọn ô lịch nào', 422);
  if (cellsToSet.length > 500) throw new AppError('Tối đa 500 ô mỗi lần', 422);
  for (const c of cellsToSet) if (!isValidDate(c.date)) throw new AppError(`Ngày không hợp lệ: ${c.date}`, 422);
}

/** Gan ca / cho nghi ('off') / bo ca dieu chinh (null, tro ve phan ca co dinh) cho 1 hoac nhieu o */
export async function setScheduleCells(user: SessionUser, cellsToSet: ScheduleCellRef[], shiftId: ScheduleCellValue): Promise<number> {
  validateCells(cellsToSet);
  await assertCanEditEmployees(user, Array.from(new Set(cellsToSet.map((c) => c.employee_id))));
  await assertUnlocked(cellsToSet.map((c) => c.date));
  return transaction(async (conn) => {
    if (typeof shiftId === 'number') await assertShiftActive(shiftId, conn);
    return writeOverrides(cellsToSet, shiftId, conn);
  });
}

/** Chuyen ca dieu chinh tu o nay sang o khac (o nguon tro ve phan ca co dinh) */
export async function moveScheduleCell(user: SessionUser, from: ScheduleCellRef, to: ScheduleCellRef, shiftId: number): Promise<void> {
  validateCells([from, to]);
  await assertCanEditEmployees(user, [from.employee_id, to.employee_id]);
  await assertUnlocked([from.date, to.date]);
  await transaction(async (conn) => {
    await assertShiftActive(shiftId, conn);
    await writeOverrides([from], null, conn);
    await writeOverrides([to], shiftId, conn);
  });
}

/**
 * Sao chep cac ca dieu chinh cua tuan truoc sang tuan dang xem
 * (thay the ca dieu chinh hien co cua cung nhan vien trong tuan dich).
 */
export async function copyPreviousWeek(user: SessionUser, week: string, employeeIds: number[]): Promise<number> {
  if (!isValidDate(week)) throw new AppError('Tuần không hợp lệ', 422);
  if (employeeIds.length === 0) return 0;
  await assertCanEditEmployees(user, employeeIds);
  const target = weekStartOf(week);
  const source = addDaysISO(target, -7);
  const targetDays = Array.from({ length: 7 }, (_, i) => addDaysISO(target, i));
  await assertUnlocked(targetDays);
  const inList = employeeIds.map(() => '?').join(',');
  return transaction(async (conn) => {
    const rows = await query<{ employee_id: number; shift_id: number | null; effective_from: string }>(
      `SELECT employee_id, shift_id, effective_from FROM shift_assignments
       WHERE is_override = 1 AND employee_id IN (${inList}) AND effective_from BETWEEN ? AND ?`,
      [...employeeIds, source, addDaysISO(source, 6)],
      conn,
    );
    await execute(
      `DELETE FROM shift_assignments WHERE is_override = 1 AND employee_id IN (${inList}) AND effective_from BETWEEN ? AND ?`,
      [...employeeIds, target, addDaysISO(target, 6)],
      conn,
    );
    for (const r of rows) {
      const date = addDaysISO(r.effective_from.slice(0, 10), 7);
      await writeOverrides([{ employee_id: r.employee_id, date }], r.shift_id ?? 'off', conn);
    }
    return rows.length;
  });
}
