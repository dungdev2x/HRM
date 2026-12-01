import 'server-only';
import { query } from '@/lib/db';

export interface LabelValue {
  label: string;
  value: number;
}

export interface MonthlyTurnover {
  month: number;
  hires: number;
  leavers: number;
}

export interface DepartmentAttendanceRow {
  department_name: string;
  employees: number;
  work_days: number;
  late_count: number;
  late_minutes: number;
}

export interface PayrollCostRow {
  code: string;
  total_gross: number;
  total_net: number;
  total_employer_cost: number;
  payslip_count: number;
}

export interface HrReport {
  year: number;
  headcount_by_status: LabelValue[];
  headcount_by_department: LabelValue[];
  gender_ratio: LabelValue[];
  age_groups: LabelValue[];
  seniority_groups: LabelValue[];
  turnover: MonthlyTurnover[];
  turnover_rate: number;
  attendance_by_department: DepartmentAttendanceRow[];
  leave_by_type: LabelValue[];
  payroll_cost: PayrollCostRow[];
  training_cost: number;
  training_hours: number;
}

const ACTIVE = "e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')";

export async function getHrReport(year: number, month: number): Promise<HrReport> {
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const [status, dept, age, seniority, hires, leavers, attendance, leave, payroll, training, headStart, gender] = await Promise.all([
    query<LabelValue>(`SELECT e.status AS label, COUNT(*) AS value FROM employees e WHERE e.deleted_at IS NULL GROUP BY e.status`),
    query<LabelValue>(
      `SELECT COALESCE(d.name, 'Chưa phân phòng') AS label, COUNT(*) AS value
       FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE ${ACTIVE}
       GROUP BY d.id, d.name ORDER BY value DESC`,
    ),
    query<LabelValue>(
      `SELECT grp AS label, COUNT(*) AS value FROM (
         SELECT CASE
           WHEN TIMESTAMPDIFF(YEAR, e.date_of_birth, CURDATE()) < 25 THEN '1. Dưới 25'
           WHEN TIMESTAMPDIFF(YEAR, e.date_of_birth, CURDATE()) < 35 THEN '2. 25 - 34'
           WHEN TIMESTAMPDIFF(YEAR, e.date_of_birth, CURDATE()) < 45 THEN '3. 35 - 44'
           WHEN TIMESTAMPDIFF(YEAR, e.date_of_birth, CURDATE()) < 55 THEN '4. 45 - 54'
           ELSE '5. Từ 55' END AS grp
         FROM employees e WHERE ${ACTIVE} AND e.date_of_birth IS NOT NULL) t
       GROUP BY grp ORDER BY grp`,
    ),
    query<LabelValue>(
      `SELECT grp AS label, COUNT(*) AS value FROM (
         SELECT CASE
           WHEN TIMESTAMPDIFF(MONTH, e.hire_date, CURDATE()) < 12 THEN '1. Dưới 1 năm'
           WHEN TIMESTAMPDIFF(YEAR, e.hire_date, CURDATE()) < 3 THEN '2. 1 - 3 năm'
           WHEN TIMESTAMPDIFF(YEAR, e.hire_date, CURDATE()) < 5 THEN '3. 3 - 5 năm'
           ELSE '4. Trên 5 năm' END AS grp
         FROM employees e WHERE ${ACTIVE}) t
       GROUP BY grp ORDER BY grp`,
    ),
    query<{ m: number; c: number }>(
      'SELECT MONTH(hire_date) AS m, COUNT(*) AS c FROM employees WHERE deleted_at IS NULL AND YEAR(hire_date) = ? GROUP BY m',
      [year],
    ),
    query<{ m: number; c: number }>(
      'SELECT MONTH(termination_date) AS m, COUNT(*) AS c FROM employees WHERE deleted_at IS NULL AND YEAR(termination_date) = ? GROUP BY m',
      [year],
    ),
    query<DepartmentAttendanceRow>(
      `SELECT COALESCE(d.name, 'Chưa phân phòng') AS department_name,
         COUNT(DISTINCT a.employee_id) AS employees,
         COALESCE(SUM(a.work_day_value), 0) AS work_days,
         SUM(a.late_minutes > 0) AS late_count,
         COALESCE(SUM(a.late_minutes), 0) AS late_minutes
       FROM attendance_records a
       JOIN employees e ON e.id = a.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE a.work_date >= ? AND a.work_date <= LAST_DAY(?)
       GROUP BY d.id, d.name ORDER BY department_name`,
      [monthStart, monthStart],
    ),
    query<LabelValue>(
      `SELECT lt.name AS label, COALESCE(SUM(lr.total_days), 0) AS value
       FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.status = 'approved' AND YEAR(lr.start_date) = ?
       GROUP BY lt.id, lt.name ORDER BY value DESC`,
      [year],
    ),
    query<PayrollCostRow>(
      `SELECT p.code, p.total_gross, p.total_net, p.total_employer_cost,
         (SELECT COUNT(*) FROM payslips s WHERE s.payroll_period_id = p.id) AS payslip_count
       FROM payroll_periods p WHERE p.year = ? ORDER BY p.month`,
      [year],
    ),
    query<{ cost: number; hours: number }>(
      `SELECT COALESCE(SUM(c.cost_per_person), 0) AS cost, COALESCE(SUM(c.duration_hours), 0) AS hours
       FROM training_enrollments en JOIN training_courses c ON c.id = en.course_id
       WHERE en.status <> 'cancelled' AND YEAR(c.start_date) = ?`,
      [year],
    ),
    query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM employees WHERE deleted_at IS NULL AND hire_date < ?
         AND (termination_date IS NULL OR termination_date >= ?)`,
      [`${year}-01-01`, `${year}-01-01`],
    ),
    query<LabelValue>(`SELECT e.gender AS label, COUNT(*) AS value FROM employees e WHERE ${ACTIVE} GROUP BY e.gender`),
  ]);

  const hireMap = new Map(hires.map((r) => [Number(r.m), Number(r.c)]));
  const leaveMap = new Map(leavers.map((r) => [Number(r.m), Number(r.c)]));
  const turnover: MonthlyTurnover[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    hires: hireMap.get(i + 1) ?? 0,
    leavers: leaveMap.get(i + 1) ?? 0,
  }));
  const totalLeavers = turnover.reduce((s, t) => s + t.leavers, 0);
  const currentHeadcount = dept.reduce((s, d) => s + Number(d.value), 0);
  const avgHeadcount = (Number(headStart[0]?.c ?? 0) + currentHeadcount) / 2 || 1;

  return {
    year,
    headcount_by_status: status.map((r) => ({ label: r.label, value: Number(r.value) })),
    headcount_by_department: dept.map((r) => ({ label: r.label, value: Number(r.value) })),
    gender_ratio: gender.map((r) => ({ label: r.label, value: Number(r.value) })),
    age_groups: age.map((r) => ({ label: r.label.slice(3), value: Number(r.value) })),
    seniority_groups: seniority.map((r) => ({ label: r.label.slice(3), value: Number(r.value) })),
    turnover,
    turnover_rate: Math.round((totalLeavers / avgHeadcount) * 1000) / 10,
    attendance_by_department: attendance.map((r) => ({
      ...r,
      employees: Number(r.employees),
      work_days: Number(r.work_days),
      late_count: Number(r.late_count),
      late_minutes: Number(r.late_minutes),
    })),
    leave_by_type: leave.map((r) => ({ label: r.label, value: Number(r.value) })),
    payroll_cost: payroll,
    training_cost: Number(training[0]?.cost ?? 0),
    training_hours: Number(training[0]?.hours ?? 0),
  };
}
