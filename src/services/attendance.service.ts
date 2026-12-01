import 'server-only';
import { deleteRow, getPool, insertRow, paginate, query, queryOne, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { todayString, toDateTimeString } from '@/lib/format';
import { scopeCondition, type AccessScope } from '@/lib/scope';
import { eachDate, getHolidaySet, isoWeekday, monthRange, parseDate } from '@/lib/workdays';
import type {
  AttendanceMonthlySummary,
  AttendanceRecord,
  AttendanceRecordWithEmployee,
  AttendanceStatus,
  CheckMethod,
  LeaveSession,
  Paginated,
  TodayAttendance,
  WorkShift,
} from '@/types';
import type { AttendanceRecordInput } from '@/validations/attendance';
import { assertDateUnlocked } from './attendance-lock.service';
import { getShift, resolveShift } from './shift.service';

/* ---------------------------- Tinh toan cong ---------------------------- */

/** Ket qua tinh cac chi so cham cong */
export interface AttendanceMetrics {
  late_minutes: number;
  early_leave_minutes: number;
  worked_minutes: number;
  work_day_value: number;
  status: AttendanceStatus;
}

/** 'YYYY-MM-DD HH:mm:ss' -> so phut (moc tuy y, chi dung de so sanh/tru) */
function toMinutes(dateTime: string): number {
  const [d, t = '00:00:00'] = dateTime.replace('T', ' ').split(' ');
  const [h, m] = t.split(':').map(Number);
  return Math.floor(parseDate(d).getTime() / 60000) + h * 60 + m;
}

function timeOnDate(date: string, time: string): number {
  return toMinutes(`${date} ${time}`);
}

/** Do dai giao nhau cua 2 khoang [a1,a2] va [b1,b2] */
function overlap(a1: number, a2: number, b1: number, b2: number): number {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
}

/**
 * Tinh di muon / ve som / so phut lam / so cong dua tren ca lam viec.
 * Ham thuan, khong truy cap DB.
 */
export function computeMetrics(
  workDate: string,
  shift: WorkShift | null,
  checkInAt: string | null,
  checkOutAt: string | null,
): AttendanceMetrics {
  if (!checkInAt) {
    return { late_minutes: 0, early_leave_minutes: 0, worked_minutes: 0, work_day_value: 0, status: 'absent' };
  }
  const inMin = toMinutes(checkInAt);
  const outMin = checkOutAt ? toMinutes(checkOutAt) : null;
  const standardMinutes = Math.round((shift?.work_hours ?? 8) * 60);

  let late = 0;
  let early = 0;
  let breakMinutes = 0;
  if (shift) {
    const start = timeOnDate(workDate, shift.start_time);
    let end = timeOnDate(workDate, shift.end_time);
    if (end <= start) end += 1440; // ca qua dem
    const rawLate = Math.max(0, inMin - start);
    late = rawLate > shift.late_grace_minutes ? rawLate : 0;
    if (outMin !== null) {
      const rawEarly = Math.max(0, end - outMin);
      early = rawEarly > shift.early_grace_minutes ? rawEarly : 0;
    }
    if (shift.break_start && shift.break_end && outMin !== null) {
      let bStart = timeOnDate(workDate, shift.break_start);
      let bEnd = timeOnDate(workDate, shift.break_end);
      if (bStart < start) {
        bStart += 1440;
        bEnd += 1440;
      }
      if (bEnd <= bStart) bEnd += 1440;
      breakMinutes = overlap(inMin, outMin, bStart, bEnd);
    }
  }

  const worked = outMin !== null ? Math.max(0, outMin - inMin - breakMinutes) : 0;
  let value = 0;
  if (outMin !== null) {
    const tolerance = Math.max(30, (shift?.late_grace_minutes ?? 0) + (shift?.early_grace_minutes ?? 0));
    if (worked >= standardMinutes - tolerance) value = 1;
    else value = Math.min(1, Math.floor((worked / standardMinutes) * 2) / 2);
  }

  let status: AttendanceStatus = 'present';
  if (late > 0) status = 'late';
  else if (early > 0) status = 'early_leave';

  return {
    late_minutes: Math.min(late, 65535),
    early_leave_minutes: Math.min(early, 65535),
    worked_minutes: Math.min(worked, 65535),
    work_day_value: value,
    status,
  };
}

/** Cac trang thai dat thu cong: so cong tuong ung */
const MANUAL_STATUS_VALUE: Partial<Record<AttendanceStatus, number>> = {
  business_trip: 1,
  absent: 0,
  on_leave: 0,
  holiday: 0,
};

/** Xay dung du lieu ban ghi tu gio vao/ra + trang thai (neu ep) */
function buildRecordData(
  workDate: string,
  shift: WorkShift | null,
  checkInAt: string | null,
  checkOutAt: string | null,
  forcedStatus: AttendanceStatus | null,
): AttendanceMetrics {
  const metrics = computeMetrics(workDate, shift, checkInAt, checkOutAt);
  if (forcedStatus) {
    metrics.status = forcedStatus;
    const forcedValue = MANUAL_STATUS_VALUE[forcedStatus];
    if (forcedValue !== undefined) metrics.work_day_value = forcedValue;
  }
  return metrics;
}

/* ------------------------------ Cham cong ------------------------------ */

export async function getRecordByDate(employeeId: number, workDate: string, conn: Queryable = getPool()): Promise<AttendanceRecord | null> {
  return queryOne<AttendanceRecord>('SELECT * FROM attendance_records WHERE employee_id = ? AND work_date = ?', [employeeId, workDate], conn);
}

/** Trang thai cham cong hom nay cua 1 nhan vien */
export async function getTodayAttendance(employeeId: number): Promise<TodayAttendance> {
  const workDate = todayString();
  const record = await getRecordByDate(employeeId, workDate);
  const shift = record?.shift_id ? await getShift(record.shift_id).catch(() => null) : await resolveShift(employeeId, workDate);
  return {
    work_date: workDate,
    record,
    shift,
    can_check_in: !record || !record.check_in_at,
    can_check_out: Boolean(record?.check_in_at),
  };
}

export async function checkIn(employeeId: number, ip: string | null): Promise<AttendanceRecord> {
  const workDate = todayString();
  const now = toDateTimeString(new Date());
  await assertDateUnlocked(workDate);
  const existing = await getRecordByDate(employeeId, workDate);
  if (existing?.check_in_at) throw new ConflictError('Bạn đã chấm công vào hôm nay');
  const shift = await resolveShift(employeeId, workDate);
  const metrics = computeMetrics(workDate, shift, now, null);
  const data = {
    shift_id: shift?.id ?? null,
    check_in_at: now,
    check_in_method: 'web' as CheckMethod,
    check_in_ip: ip,
    late_minutes: metrics.late_minutes,
    early_leave_minutes: 0,
    worked_minutes: 0,
    work_day_value: 0,
    status: metrics.status,
  };
  if (existing) await updateRow('attendance_records', existing.id, data);
  else await insertRow('attendance_records', { employee_id: employeeId, work_date: workDate, ...data });
  return (await getRecordByDate(employeeId, workDate)) as AttendanceRecord;
}

/** Cham cong ra; cho phep cham lai nhieu lan, lan cuoi duoc tinh */
export async function checkOut(employeeId: number, ip: string | null): Promise<AttendanceRecord> {
  const workDate = todayString();
  await assertDateUnlocked(workDate);
  const record = await getRecordByDate(employeeId, workDate);
  if (!record?.check_in_at) throw new ConflictError('Bạn chưa chấm công vào hôm nay');
  const now = toDateTimeString(new Date());
  const shift = record.shift_id ? await getShift(record.shift_id).catch(() => null) : await resolveShift(employeeId, workDate);
  const metrics = computeMetrics(workDate, shift, record.check_in_at, now);
  await updateRow('attendance_records', record.id, { check_out_at: now, check_out_ip: ip, ...metrics });
  return (await getRecordByDate(employeeId, workDate)) as AttendanceRecord;
}

const SELECT_RECORD = `
  SELECT ar.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, s.name AS shift_name
  FROM attendance_records ar
  JOIN employees e ON e.id = ar.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN work_shifts s ON s.id = ar.shift_id`;

export interface AttendanceFilter {
  from?: string;
  to?: string;
  department_id?: string;
  employee_id?: string;
  status?: string;
  search?: string;
  page: number;
  pageSize: number;
}

export async function listAttendance(scope: AccessScope, filter: AttendanceFilter): Promise<Paginated<AttendanceRecordWithEmployee>> {
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'ar.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('ar.work_date >= ?', filter.from);
  w.add('ar.work_date <= ?', filter.to);
  w.add('e.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  w.add('ar.employee_id = ?', filter.employee_id ? Number(filter.employee_id) : undefined);
  w.add('ar.status = ?', filter.status);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return paginate<AttendanceRecordWithEmployee>(
    `${SELECT_RECORD} ${w.sql()} ORDER BY ar.work_date DESC, e.full_name`,
    `SELECT COUNT(*) FROM attendance_records ar JOIN employees e ON e.id = ar.employee_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getAttendanceRecord(id: number): Promise<AttendanceRecordWithEmployee> {
  const row = await queryOne<AttendanceRecordWithEmployee>(`${SELECT_RECORD} WHERE ar.id = ?`, [id]);
  if (!row) throw new NotFoundError('Bản ghi chấm công');
  return row;
}

async function shiftFor(employeeId: number, workDate: string, shiftId: number | null, conn: Queryable = getPool()): Promise<WorkShift | null> {
  if (shiftId) return getShift(shiftId, conn);
  return resolveShift(employeeId, workDate, conn);
}

/** HR tao ban ghi cham cong thu cong */
export async function createAttendanceRecord(input: AttendanceRecordInput): Promise<number> {
  await assertDateUnlocked(input.work_date);
  const existing = await getRecordByDate(input.employee_id, input.work_date);
  if (existing) throw new ConflictError('Nhân viên đã có bản ghi chấm công ngày này, hãy sửa bản ghi hiện có');
  const shift = await shiftFor(input.employee_id, input.work_date, input.shift_id);
  const metrics = buildRecordData(input.work_date, shift, input.check_in_at, input.check_out_at, input.status);
  return insertRow('attendance_records', {
    employee_id: input.employee_id,
    work_date: input.work_date,
    shift_id: shift?.id ?? null,
    check_in_at: input.check_in_at,
    check_out_at: input.check_out_at,
    check_in_method: input.check_in_method,
    note: input.note,
    ...metrics,
  });
}

export async function updateAttendanceRecord(id: number, input: AttendanceRecordInput): Promise<void> {
  const current = await getAttendanceRecord(id);
  await assertDateUnlocked(current.work_date);
  await assertDateUnlocked(input.work_date);
  if (current.employee_id !== input.employee_id || current.work_date !== input.work_date) {
    const dup = await getRecordByDate(input.employee_id, input.work_date);
    if (dup && dup.id !== id) throw new ConflictError('Nhân viên đã có bản ghi chấm công ngày này');
  }
  const shift = await shiftFor(input.employee_id, input.work_date, input.shift_id);
  const metrics = buildRecordData(input.work_date, shift, input.check_in_at, input.check_out_at, input.status);
  await updateRow('attendance_records', id, {
    employee_id: input.employee_id,
    work_date: input.work_date,
    shift_id: shift?.id ?? null,
    check_in_at: input.check_in_at,
    check_out_at: input.check_out_at,
    check_in_method: input.check_in_method,
    note: input.note,
    ...metrics,
  });
}

export async function deleteAttendanceRecord(id: number): Promise<void> {
  const current = await getAttendanceRecord(id);
  await assertDateUnlocked(current.work_date);
  await deleteRow('attendance_records', id);
}

/**
 * Ghi de gio vao/ra (dung khi duyet giai trinh). Giu nguyen gio cu neu khong de nghi.
 */
export async function upsertAttendanceTimes(
  employeeId: number,
  workDate: string,
  checkInAt: string | null,
  checkOutAt: string | null,
  note: string | null,
  conn: Queryable = getPool(),
): Promise<void> {
  await assertDateUnlocked(workDate, conn);
  const existing = await getRecordByDate(employeeId, workDate, conn);
  const inAt = checkInAt ?? existing?.check_in_at ?? null;
  const outAt = checkOutAt ?? existing?.check_out_at ?? null;
  const shift = await shiftFor(employeeId, workDate, existing?.shift_id ?? null, conn);
  const metrics = computeMetrics(workDate, shift, inAt, outAt);
  const data = {
    shift_id: shift?.id ?? null,
    check_in_at: inAt,
    check_out_at: outAt,
    check_in_method: 'manual' as CheckMethod,
    note,
    ...metrics,
  };
  if (existing) await updateRow('attendance_records', existing.id, data, conn);
  else await insertRow('attendance_records', { employee_id: employeeId, work_date: workDate, ...data }, conn);
}

/* --------------------------- Bang cong thang --------------------------- */

/** 1 o trong bang cong */
export interface AttendanceGridCell {
  status: AttendanceStatus | 'weekend' | 'none';
  value: number;
  late_minutes: number;
}

export interface AttendanceGridRow {
  summary: AttendanceMonthlySummary;
  cells: Record<string, AttendanceGridCell>;
}

export interface AttendanceGrid {
  year: number;
  month: number;
  days: string[];
  rows: AttendanceGridRow[];
}

interface GridEmployee {
  id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
  hire_date: string;
  termination_date: string | null;
}

interface LeaveSpan {
  employee_id: number;
  start_date: string;
  end_date: string;
  start_session: LeaveSession;
  end_session: LeaveSession;
}

/** Nhan ky hieu hien thi cho tung trang thai */
export const GRID_SYMBOLS: Record<AttendanceGridCell['status'], string> = {
  present: 'X',
  late: 'M',
  early_leave: 'S',
  absent: 'V',
  on_leave: 'P',
  holiday: 'L',
  business_trip: 'CT',
  weekend: '',
  none: '',
};

/**
 * Lay bang cong thang (luoi nhan vien x ngay) kem tong hop.
 * @param employeeIds gioi han theo pham vi (null = tat ca)
 */
export async function getMonthlyGrid(
  year: number,
  month: number,
  departmentId?: number,
  employeeIds: number[] | null = null,
): Promise<AttendanceGrid> {
  const { start, end } = monthRange(year, month);
  const days = eachDate(start, end);
  const today = todayString();
  const holidays = await getHolidaySet(start, end);

  const w = new WhereBuilder();
  w.raw('e.deleted_at IS NULL');
  w.raw('e.hire_date <= ?', end);
  w.raw('(e.termination_date IS NULL OR e.termination_date >= ?)', start);
  w.add('e.department_id = ?', departmentId);
  if (employeeIds) {
    if (employeeIds.length === 0) w.raw('1 = 0');
    else w.raw(`e.id IN (${employeeIds.map(() => '?').join(',')})`, ...employeeIds);
  }
  const employees = await query<GridEmployee>(
    `SELECT e.id, e.employee_code, e.full_name, d.name AS department_name, e.hire_date, e.termination_date
     FROM employees e LEFT JOIN departments d ON d.id = e.department_id
     ${w.sql()} ORDER BY d.name, e.full_name`,
    w.params,
  );
  if (employees.length === 0) return { year, month, days, rows: [] };
  const ids = employees.map((e) => e.id);
  const inIds = ids.map(() => '?').join(',');

  const [records, leaves, overtime] = await Promise.all([
    query<AttendanceRecord>(
      `SELECT * FROM attendance_records WHERE employee_id IN (${inIds}) AND work_date BETWEEN ? AND ?`,
      [...ids, start, end],
    ),
    query<LeaveSpan>(
      `SELECT employee_id, start_date, end_date, start_session, end_session FROM leave_requests
       WHERE status = 'approved' AND employee_id IN (${inIds}) AND start_date <= ? AND end_date >= ?`,
      [...ids, end, start],
    ),
    query<{ employee_id: number; hours: number }>(
      `SELECT employee_id, COALESCE(SUM(hours), 0) AS hours FROM overtime_requests
       WHERE status = 'approved' AND employee_id IN (${inIds}) AND work_date BETWEEN ? AND ? GROUP BY employee_id`,
      [...ids, start, end],
    ),
  ]);

  const recordMap = new Map<string, AttendanceRecord>(records.map((r) => [`${r.employee_id}|${r.work_date}`, r]));
  const otMap = new Map<number, number>(overtime.map((o) => [o.employee_id, Number(o.hours)]));
  const leaveMap = new Map<string, number>();
  for (const l of leaves) {
    for (const d of eachDate(l.start_date, l.end_date)) {
      if (d < start || d > end) continue;
      const wd = isoWeekday(parseDate(d));
      if (wd > 5 || holidays.has(d)) continue;
      let v = 1;
      if (d === l.start_date && l.start_session !== 'full') v = 0.5;
      if (d === l.end_date && l.end_date !== l.start_date && l.end_session !== 'full') v = 0.5;
      leaveMap.set(`${l.employee_id}|${d}`, (leaveMap.get(`${l.employee_id}|${d}`) ?? 0) + v);
    }
  }

  const rows: AttendanceGridRow[] = employees.map((emp) => {
    const summary: AttendanceMonthlySummary = {
      employee_id: emp.id,
      employee_code: emp.employee_code,
      employee_name: emp.full_name,
      department_name: emp.department_name,
      work_days: 0,
      late_count: 0,
      late_minutes: 0,
      early_leave_count: 0,
      absent_days: 0,
      leave_days: 0,
      overtime_hours: otMap.get(emp.id) ?? 0,
    };
    const cells: Record<string, AttendanceGridCell> = {};
    for (const d of days) {
      const key = `${emp.id}|${d}`;
      const rec = recordMap.get(key);
      const leave = leaveMap.get(key) ?? 0;
      const isWeekend = isoWeekday(parseDate(d)) > 5;
      if (leave > 0) summary.leave_days += Math.min(1, leave);
      if (rec) {
        summary.work_days += Number(rec.work_day_value);
        if (rec.late_minutes > 0) {
          summary.late_count++;
          summary.late_minutes += rec.late_minutes;
        }
        if (rec.early_leave_minutes > 0) summary.early_leave_count++;
        if (rec.status === 'absent') summary.absent_days++;
        cells[d] = { status: rec.status, value: Number(rec.work_day_value), late_minutes: rec.late_minutes };
      } else if (leave > 0) {
        cells[d] = { status: 'on_leave', value: 0, late_minutes: 0 };
      } else if (holidays.has(d)) {
        cells[d] = { status: 'holiday', value: 0, late_minutes: 0 };
      } else if (isWeekend) {
        cells[d] = { status: 'weekend', value: 0, late_minutes: 0 };
      } else if (d < emp.hire_date || (emp.termination_date !== null && d > emp.termination_date)) {
        cells[d] = { status: 'none', value: 0, late_minutes: 0 };
      } else if (d < today) {
        summary.absent_days++;
        cells[d] = { status: 'absent', value: 0, late_minutes: 0 };
      } else {
        cells[d] = { status: 'none', value: 0, late_minutes: 0 };
      }
    }
    summary.work_days = Math.round(summary.work_days * 100) / 100;
    return { summary, cells };
  });

  return { year, month, days, rows };
}

/** Tong hop cong thang (khong kem luoi ngay) */
export async function getMonthlySummary(
  year: number,
  month: number,
  departmentId?: number,
  employeeIds: number[] | null = null,
): Promise<AttendanceMonthlySummary[]> {
  const grid = await getMonthlyGrid(year, month, departmentId, employeeIds);
  return grid.rows.map((r) => r.summary);
}

/** Xuat bang cong ra CSV (UTF-8 BOM de mo bang Excel) */
export function gridToCsv(grid: AttendanceGrid): string {
  const esc = (v: string | number | null): string => {
    const s = v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Mã NV',
    'Họ tên',
    'Phòng ban',
    ...grid.days.map((d) => d.slice(8, 10)),
    'Công',
    'Đi muộn (lần)',
    'Đi muộn (phút)',
    'Về sớm (lần)',
    'Nghỉ phép',
    'Vắng',
    'OT (giờ)',
  ];
  const lines = [header.map(esc).join(',')];
  for (const row of grid.rows) {
    const s = row.summary;
    lines.push(
      [
        s.employee_code,
        s.employee_name,
        s.department_name,
        ...grid.days.map((d) => {
          const c = row.cells[d];
          if (!c) return '';
          const sym = GRID_SYMBOLS[c.status];
          return c.value === 0.5 ? `${sym}/2` : sym;
        }),
        s.work_days,
        s.late_count,
        s.late_minutes,
        s.early_leave_count,
        s.leave_days,
        s.absent_days,
        s.overtime_hours,
      ]
        .map(esc)
        .join(','),
    );
  }
  return `﻿${lines.join('\r\n')}`;
}
