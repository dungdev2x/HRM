import 'server-only';
import { query } from '@/lib/db';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { eachDate, getHolidaySet, isoWeekday, monthRange, parseDate } from '@/lib/workdays';
import type { LeaveSession, SessionUser } from '@/types';

/** 1 o trong lich nghi */
export interface CalendarEntry {
  kind: 'leave' | 'trip';
  status: 'pending' | 'approved' | 'completed';
  label: string;
  color: string;
  /** Nua ngay (buoi sang / chieu) */
  half: boolean;
  link: string;
}

export interface CalendarRow {
  employee_id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
  /** Theo ngay YYYY-MM-DD */
  cells: Record<string, CalendarEntry[]>;
  /** Tong ngay nghi da duyet trong thang (khong tinh cong tac) */
  approved_leave_days: number;
}

export interface LeaveCalendar {
  year: number;
  month: number;
  days: { date: string; day: number; weekday: number; is_weekend: boolean; holiday: string | null }[];
  rows: CalendarRow[];
  legend: { label: string; color: string }[];
}

const TRIP_COLOR = '#6a4ce2';
const DEFAULT_COLOR = '#257de0';

interface SpanRow {
  id: number;
  employee_id: number;
  start_date: string;
  end_date: string;
  start_session: LeaveSession;
  end_session: LeaveSession;
  status: 'pending' | 'approved' | 'completed';
  label: string;
  color: string | null;
  total_days?: number;
}

/**
 * Lich nghi theo thang:
 * - HR (manage / view_all): toan bo nhan vien (loc phong ban)
 * - Quan ly (approve): nhom cua minh
 * - Nhan vien: ban than + dong nghiep cung phong ban
 */
export async function getLeaveCalendar(user: SessionUser, year: number, month: number, departmentId?: number): Promise<LeaveCalendar> {
  const { start, end } = monthRange(year, month);
  const scope = await getAccessScope(user, 'leave');
  const params: (string | number)[] = [];
  let where = "e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')";
  if (scope.kind === 'team') {
    where += ` AND e.id IN (${scope.employeeIds.map(() => '?').join(',') || 'NULL'})`;
    params.push(...scope.employeeIds);
  } else if (scope.kind === 'self') {
    where += ' AND (e.id = ? OR (e.department_id IS NOT NULL AND e.department_id = (SELECT department_id FROM employees WHERE id = ?)))';
    params.push(user.employee_id ?? -1, user.employee_id ?? -1);
  }
  if (departmentId && (scope.kind === 'all' || can(user.role, 'leave', 'view_all'))) {
    where += ' AND e.department_id = ?';
    params.push(departmentId);
  }
  const employees = await query<{ id: number; employee_code: string; full_name: string; department_name: string | null }>(
    `SELECT e.id, e.employee_code, e.full_name, d.name AS department_name
     FROM employees e LEFT JOIN departments d ON d.id = e.department_id
     WHERE ${where} ORDER BY d.name, e.full_name LIMIT 300`,
    params,
  );
  const ids = employees.map((e) => e.id);
  const holidays = await getHolidaySet(start, end);
  const holidayNames = new Map(
    (await query<{ holiday_date: string; name: string }>('SELECT holiday_date, name FROM holidays WHERE holiday_date BETWEEN ? AND ?', [start, end])).map(
      (h) => [h.holiday_date.slice(0, 10), h.name],
    ),
  );
  const days = eachDate(start, end).map((date) => {
    const wd = isoWeekday(parseDate(date));
    return {
      date,
      day: Number(date.slice(8, 10)),
      weekday: wd,
      is_weekend: wd >= 6,
      holiday: holidays.has(date) ? (holidayNames.get(date) ?? 'Ngày lễ') : null,
    };
  });

  const inList = ids.length ? ids.map(() => '?').join(',') : 'NULL';
  const [leaves, trips] = await Promise.all([
    query<SpanRow>(
      `SELECT lr.id, lr.employee_id, lr.start_date, lr.end_date, lr.start_session, lr.end_session, lr.status, lr.total_days,
         lt.name AS label, lt.color
       FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.status IN ('pending','approved') AND lr.start_date <= ? AND lr.end_date >= ? AND lr.employee_id IN (${inList})`,
      [end, start, ...ids],
    ),
    query<SpanRow>(
      `SELECT t.id, t.employee_id, t.start_date, t.end_date, t.start_session, t.end_session, t.status,
         CONCAT('Công tác: ', t.destination) AS label, NULL AS color
       FROM business_trips t
       WHERE t.status IN ('pending','approved','completed') AND t.start_date <= ? AND t.end_date >= ? AND t.employee_id IN (${inList})`,
      [end, start, ...ids],
    ),
  ]);

  const rows: CalendarRow[] = employees.map((e) => ({
    employee_id: e.id,
    employee_code: e.employee_code,
    full_name: e.full_name,
    department_name: e.department_name,
    cells: {},
    approved_leave_days: 0,
  }));
  const rowById = new Map(rows.map((r) => [r.employee_id, r]));
  const workDay = (d: { is_weekend: boolean; holiday: string | null }): boolean => !d.is_weekend && !d.holiday;

  const place = (span: SpanRow, kind: 'leave' | 'trip'): void => {
    const row = rowById.get(span.employee_id);
    if (!row) return;
    for (const d of days) {
      if (d.date < span.start_date.slice(0, 10) || d.date > span.end_date.slice(0, 10) || !workDay(d)) continue;
      const half =
        (d.date === span.start_date.slice(0, 10) && span.start_session !== 'full') ||
        (d.date === span.end_date.slice(0, 10) && span.end_session !== 'full');
      (row.cells[d.date] ??= []).push({
        kind,
        status: span.status,
        label: span.label,
        color: kind === 'trip' ? TRIP_COLOR : (span.color ?? DEFAULT_COLOR),
        half,
        link: kind === 'trip' ? `/business-trips/${span.id}` : `/leave/${span.id}`,
      });
      if (kind === 'leave' && span.status === 'approved') row.approved_leave_days += half ? 0.5 : 1;
    }
  };
  leaves.forEach((l) => place(l, 'leave'));
  trips.forEach((t) => place(t, 'trip'));

  const legendMap = new Map<string, string>();
  leaves.forEach((l) => legendMap.set(l.label, l.color ?? DEFAULT_COLOR));
  const legend = [...legendMap].map(([label, color]) => ({ label, color }));
  if (trips.length) legend.push({ label: 'Công tác', color: TRIP_COLOR });

  return { year, month, days, rows, legend };
}
