import 'server-only';
import { query, queryOne, queryScalar } from '@/lib/db';
import { todayString } from '@/lib/format';
import { getSubordinateIds } from '@/lib/scope';
import type { SessionUser } from '@/types';
import { countPendingForUser } from './approval-engine.service';

/**
 * Du lieu bang dieu khien, chia thanh cac khoi theo quyen:
 * - personal: moi nguoi co ho so nhan vien
 * - manager:  nguoi co quyen duyet (cap duoi)
 * - hr:       quan ly nhan su
 * - finance:  luong / tai chinh
 * - admin:    quan tri he thong
 * Phan bieu do phan tich nhan su lay tu report.service.
 */

type Param = string | number;

async function count(sql: string, params: Param[] = []): Promise<number> {
  return Number((await queryScalar<number>(sql, params)) ?? 0);
}

async function sum(sql: string, params: Param[] = []): Promise<number> {
  return Number((await queryScalar<number>(sql, params)) ?? 0);
}

const ACTIVE_EMP = "e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')";

function monthStartOf(today: string): string {
  return `${today.slice(0, 7)}-01`;
}

function inList(ids: number[]): { sql: string; params: number[] } {
  return ids.length ? { sql: ids.map(() => '?').join(','), params: ids } : { sql: 'NULL', params: [] };
}

export interface AnnouncementBrief {
  id: number;
  title: string;
  published_at: string | null;
  priority: string;
}

// ------------------------------------------------------------------
// Ca nhan
// ------------------------------------------------------------------

export interface PersonalStats {
  month_work_days: number;
  month_late_count: number;
  month_late_minutes: number;
  annual_leave_remaining: number | null;
  leave_balances: { leave_type_name: string; remaining: number; entitled: number }[];
  pending_requests: number;
  /** So don dang cho chinh nguoi dung duyet (hop duyet) */
  approvals_waiting: number;
  last_payslip: { id: number; period_name: string; net_salary: number } | null;
  overtime_hours_month: number;
  active_trainings: number;
  goal_progress: number | null;
  goal_count: number;
  my_assets: number;
  upcoming_holidays: { name: string; holiday_date: string }[];
  announcements: AnnouncementBrief[];
}

export async function getPersonalStats(user: SessionUser): Promise<PersonalStats> {
  const today = todayString();
  const monthStart = monthStartOf(today);
  const empId = user.employee_id ?? -1;
  const year = Number(today.slice(0, 4));
  const [balances, pending, work, late, payslip, ot, trainings, goals, assets, holidays, announcements, approvalsWaiting] = await Promise.all([
    query<{ code: string; leave_type_name: string; remaining: number; entitled: number }>(
      `SELECT lt.code, lt.name AS leave_type_name,
         (lb.entitled_days + lb.carried_over_days + lb.adjustment_days - lb.used_days) AS remaining,
         (lb.entitled_days + lb.carried_over_days + lb.adjustment_days) AS entitled
       FROM leave_balances lb JOIN leave_types lt ON lt.id = lb.leave_type_id
       WHERE lb.employee_id = ? AND lb.year = ? ORDER BY lt.name`,
      [empId, year],
    ),
    count(
      `SELECT (SELECT COUNT(*) FROM leave_requests WHERE employee_id = ? AND status = 'pending')
            + (SELECT COUNT(*) FROM overtime_requests WHERE employee_id = ? AND status = 'pending')
            + (SELECT COUNT(*) FROM expense_claims WHERE employee_id = ? AND status = 'pending')
            + (SELECT COUNT(*) FROM attendance_adjustments WHERE employee_id = ? AND status = 'pending')
            + (SELECT COUNT(*) FROM business_trips WHERE employee_id = ? AND status = 'pending')
            + (SELECT COUNT(*) FROM salary_advances WHERE employee_id = ? AND status = 'pending')
            + (SELECT COUNT(*) FROM resignation_requests WHERE employee_id = ? AND status = 'pending')`,
      [empId, empId, empId, empId, empId, empId, empId],
    ),
    sum('SELECT COALESCE(SUM(work_day_value), 0) FROM attendance_records WHERE employee_id = ? AND work_date >= ?', [empId, monthStart]),
    queryOne<{ c: number; m: number }>(
      'SELECT COUNT(*) AS c, COALESCE(SUM(late_minutes), 0) AS m FROM attendance_records WHERE employee_id = ? AND work_date >= ? AND late_minutes > 0',
      [empId, monthStart],
    ),
    queryOne<{ id: number; period_name: string; net_salary: number }>(
      `SELECT ps.id, pp.name AS period_name, ps.net_salary FROM payslips ps
       JOIN payroll_periods pp ON pp.id = ps.payroll_period_id
       WHERE ps.employee_id = ? AND ps.status <> 'draft' ORDER BY pp.year DESC, pp.month DESC LIMIT 1`,
      [empId],
    ),
    sum(
      "SELECT COALESCE(SUM(hours), 0) FROM overtime_requests WHERE employee_id = ? AND status = 'approved' AND work_date >= ?",
      [empId, monthStart],
    ),
    count("SELECT COUNT(*) FROM training_enrollments WHERE employee_id = ? AND status IN ('registered','attending')", [empId]),
    queryOne<{ c: number; p: number | null }>(
      `SELECT COUNT(*) AS c, AVG(g.progress) AS p FROM performance_goals g
       JOIN review_cycles rc ON rc.id = g.review_cycle_id
       WHERE g.employee_id = ? AND rc.status <> 'completed' AND g.status <> 'cancelled'`,
      [empId],
    ),
    count("SELECT COUNT(*) FROM assets WHERE current_holder_id = ? AND status = 'assigned'", [empId]),
    query<{ name: string; holiday_date: string }>('SELECT name, holiday_date FROM holidays WHERE holiday_date >= ? ORDER BY holiday_date LIMIT 5', [today]),
    query<AnnouncementBrief>(
      `SELECT a.id, a.title, a.published_at, a.priority FROM announcements a
       WHERE a.published_at IS NOT NULL AND a.published_at <= NOW() AND (a.expires_at IS NULL OR a.expires_at > NOW())
         AND (a.department_id IS NULL OR a.department_id = (SELECT department_id FROM employees WHERE id = ?))
       ORDER BY a.is_pinned DESC, a.published_at DESC LIMIT 5`,
      [empId],
    ),
    countPendingForUser(user).catch(() => 0),
  ]);
  const annual = balances.find((b) => b.code === 'AL');
  return {
    month_work_days: work,
    month_late_count: Number(late?.c ?? 0),
    month_late_minutes: Number(late?.m ?? 0),
    annual_leave_remaining: annual ? Number(annual.remaining) : null,
    leave_balances: balances.map((b) => ({ leave_type_name: b.leave_type_name, remaining: Number(b.remaining), entitled: Number(b.entitled) })),
    pending_requests: pending,
    approvals_waiting: approvalsWaiting,
    last_payslip: payslip,
    overtime_hours_month: ot,
    active_trainings: trainings,
    goal_progress: goals?.p === null || goals?.p === undefined ? null : Math.round(Number(goals.p)),
    goal_count: Number(goals?.c ?? 0),
    my_assets: assets,
    upcoming_holidays: holidays,
    announcements,
  };
}

// ------------------------------------------------------------------
// Quan ly (doi nhom cap duoi)
// ------------------------------------------------------------------

export interface ManagerStats {
  team_size: number;
  present_today: number;
  on_leave_today: number;
  late_this_month: number;
  pending: { leave: number; overtime: number; adjustments: number; expenses: number; resignations: number };
  top_late: { full_name: string; late_count: number; late_minutes: number }[];
  team_attendance: { date: string; present: number }[];
}

export async function getManagerStats(managerEmployeeId: number): Promise<ManagerStats> {
  const today = todayString();
  const monthStart = monthStartOf(today);
  const team = (await getSubordinateIds(managerEmployeeId)).filter((id) => id !== managerEmployeeId);
  const t = inList(team);
  const [size, present, onLeave, late, leave, ot, adj, exp, res, topLate, trend] = await Promise.all([
    count(`SELECT COUNT(*) FROM employees e WHERE e.id IN (${t.sql}) AND ${ACTIVE_EMP}`, t.params),
    count(`SELECT COUNT(*) FROM attendance_records WHERE work_date = ? AND check_in_at IS NOT NULL AND employee_id IN (${t.sql})`, [today, ...t.params]),
    count(
      `SELECT COUNT(DISTINCT employee_id) FROM leave_requests WHERE status = 'approved' AND ? BETWEEN start_date AND end_date AND employee_id IN (${t.sql})`,
      [today, ...t.params],
    ),
    count(`SELECT COUNT(*) FROM attendance_records WHERE work_date >= ? AND late_minutes > 0 AND employee_id IN (${t.sql})`, [monthStart, ...t.params]),
    count(`SELECT COUNT(*) FROM leave_requests WHERE status = 'pending' AND employee_id IN (${t.sql})`, t.params),
    count(`SELECT COUNT(*) FROM overtime_requests WHERE status = 'pending' AND employee_id IN (${t.sql})`, t.params),
    count(`SELECT COUNT(*) FROM attendance_adjustments WHERE status = 'pending' AND employee_id IN (${t.sql})`, t.params),
    count(`SELECT COUNT(*) FROM expense_claims WHERE status = 'pending' AND employee_id IN (${t.sql})`, t.params),
    count(`SELECT COUNT(*) FROM resignation_requests WHERE status = 'pending' AND employee_id IN (${t.sql})`, t.params),
    query<{ full_name: string; late_count: number; late_minutes: number }>(
      `SELECT e.full_name, COUNT(*) AS late_count, SUM(a.late_minutes) AS late_minutes
       FROM attendance_records a JOIN employees e ON e.id = a.employee_id
       WHERE a.work_date >= ? AND a.late_minutes > 0 AND a.employee_id IN (${t.sql})
       GROUP BY e.id, e.full_name ORDER BY late_count DESC, late_minutes DESC LIMIT 5`,
      [monthStart, ...t.params],
    ),
    query<{ date: string; present: number }>(
      `SELECT work_date AS date, COUNT(*) AS present FROM attendance_records
       WHERE work_date >= DATE_SUB(?, INTERVAL 20 DAY) AND check_in_at IS NOT NULL AND employee_id IN (${t.sql})
       GROUP BY work_date ORDER BY work_date`,
      [today, ...t.params],
    ),
  ]);
  return {
    team_size: size,
    present_today: present,
    on_leave_today: onLeave,
    late_this_month: late,
    pending: { leave, overtime: ot, adjustments: adj, expenses: exp, resignations: res },
    top_late: topLate.map((r) => ({ ...r, late_count: Number(r.late_count), late_minutes: Number(r.late_minutes) })),
    team_attendance: trend.map((r) => ({ date: r.date, present: Number(r.present) })),
  };
}

// ------------------------------------------------------------------
// Nhan su
// ------------------------------------------------------------------

export interface HrStats {
  headcount: number;
  active: number;
  probation: number;
  new_hires_month: number;
  leavers_month: number;
  present_today: number;
  late_today: number;
  on_leave_today: number;
  probation_ending_30d: number;
  contracts_expiring_30d: number;
  without_active_contract: number;
  pending_leave: number;
  pending_overtime: number;
  pending_resignations: number;
  open_jobs: number;
  active_candidates: number;
  interviews_7d: number;
  upcoming_birthdays: { id: number; full_name: string; date_of_birth: string; department_name: string | null }[];
  expiring_contracts: { id: number; contract_no: string; employee_name: string; end_date: string }[];
  probation_list: { id: number; full_name: string; probation_end_date: string }[];
}

export async function getHrStats(): Promise<HrStats> {
  const today = todayString();
  const monthStart = monthStartOf(today);
  const [
    headcount,
    active,
    probation,
    hires,
    leavers,
    present,
    lateToday,
    onLeave,
    probEnding,
    contractsExp,
    noContract,
    pLeave,
    pOt,
    pRes,
    jobs,
    candidates,
    interviews,
    birthdays,
    expiring,
    probationList,
  ] = await Promise.all([
    count(`SELECT COUNT(*) FROM employees e WHERE ${ACTIVE_EMP}`),
    count("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status = 'active'"),
    count("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status = 'probation'"),
    count('SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND hire_date >= ?', [monthStart]),
    count('SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND termination_date >= ?', [monthStart]),
    count('SELECT COUNT(*) FROM attendance_records WHERE work_date = ? AND check_in_at IS NOT NULL', [today]),
    count('SELECT COUNT(*) FROM attendance_records WHERE work_date = ? AND late_minutes > 0', [today]),
    count("SELECT COUNT(DISTINCT employee_id) FROM leave_requests WHERE status = 'approved' AND ? BETWEEN start_date AND end_date", [today]),
    count(
      "SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status = 'probation' AND probation_end_date BETWEEN ? AND DATE_ADD(?, INTERVAL 30 DAY)",
      [today, today],
    ),
    count(
      "SELECT COUNT(*) FROM contracts WHERE status = 'active' AND end_date IS NOT NULL AND end_date BETWEEN ? AND DATE_ADD(?, INTERVAL 30 DAY)",
      [today, today],
    ),
    count(
      `SELECT COUNT(*) FROM employees e WHERE ${ACTIVE_EMP}
         AND NOT EXISTS (SELECT 1 FROM contracts c WHERE c.employee_id = e.id AND c.status = 'active')`,
    ),
    count("SELECT COUNT(*) FROM leave_requests WHERE status = 'pending'"),
    count("SELECT COUNT(*) FROM overtime_requests WHERE status = 'pending'"),
    count("SELECT COUNT(*) FROM resignation_requests WHERE status = 'pending'"),
    count("SELECT COUNT(*) FROM job_postings WHERE status = 'open'"),
    count("SELECT COUNT(*) FROM candidates WHERE stage NOT IN ('hired','rejected')"),
    count("SELECT COUNT(*) FROM interviews WHERE result = 'pending' AND scheduled_at BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 7 DAY)"),
    query<{ id: number; full_name: string; date_of_birth: string; department_name: string | null }>(
      `SELECT e.id, e.full_name, e.date_of_birth, d.name AS department_name
       FROM employees e LEFT JOIN departments d ON d.id = e.department_id
       WHERE ${ACTIVE_EMP} AND e.date_of_birth IS NOT NULL
         AND DATEDIFF(
           DATE_ADD(e.date_of_birth, INTERVAL (YEAR(?) - YEAR(e.date_of_birth) + IF(DATE_FORMAT(?, '%m%d') > DATE_FORMAT(e.date_of_birth, '%m%d'), 1, 0)) YEAR),
           ?) BETWEEN 0 AND 30
       ORDER BY DATE_FORMAT(e.date_of_birth, '%m%d') LIMIT 6`,
      [today, today, today],
    ),
    query<{ id: number; contract_no: string; employee_name: string; end_date: string }>(
      `SELECT c.id, c.contract_no, e.full_name AS employee_name, c.end_date
       FROM contracts c JOIN employees e ON e.id = c.employee_id
       WHERE c.status = 'active' AND c.end_date IS NOT NULL AND c.end_date BETWEEN ? AND DATE_ADD(?, INTERVAL 30 DAY)
       ORDER BY c.end_date LIMIT 6`,
      [today, today],
    ),
    query<{ id: number; full_name: string; probation_end_date: string }>(
      `SELECT id, full_name, probation_end_date FROM employees
       WHERE deleted_at IS NULL AND status = 'probation' AND probation_end_date IS NOT NULL
       ORDER BY probation_end_date LIMIT 6`,
    ),
  ]);
  return {
    headcount,
    active,
    probation,
    new_hires_month: hires,
    leavers_month: leavers,
    present_today: present,
    late_today: lateToday,
    on_leave_today: onLeave,
    probation_ending_30d: probEnding,
    contracts_expiring_30d: contractsExp,
    without_active_contract: noContract,
    pending_leave: pLeave,
    pending_overtime: pOt,
    pending_resignations: pRes,
    open_jobs: jobs,
    active_candidates: candidates,
    interviews_7d: interviews,
    upcoming_birthdays: birthdays,
    expiring_contracts: expiring,
    probation_list: probationList,
  };
}

// ------------------------------------------------------------------
// Luong & tai chinh
// ------------------------------------------------------------------

export interface FinanceStats {
  last_payroll: { id: number; name: string; total_net: number; total_employer_cost: number; status: string } | null;
  payroll_cost_ytd: number;
  pending_claims: number;
  pending_claims_amount: number;
  approved_unpaid_amount: number;
  pending_advances: number;
  pending_advances_amount: number;
  income_month: number;
  expense_month: number;
  budgets_over_80: number;
  monthly_cashflow: { month: number; income: number; expense: number }[];
}

export async function getFinanceStats(): Promise<FinanceStats> {
  const today = todayString();
  const monthStart = monthStartOf(today);
  const year = Number(today.slice(0, 4));
  const [last, ytd, pc, pca, aup, pa, paa, inc, exp, budgets, cash] = await Promise.all([
    queryOne<{ id: number; name: string; total_net: number; total_employer_cost: number; status: string }>(
      `SELECT id, name, total_net, total_employer_cost, status FROM payroll_periods
       WHERE status IN ('calculated','approved','paid') ORDER BY year DESC, month DESC LIMIT 1`,
    ),
    sum("SELECT COALESCE(SUM(total_employer_cost), 0) FROM payroll_periods WHERE year = ? AND status IN ('approved','paid')", [year]),
    count("SELECT COUNT(*) FROM expense_claims WHERE status = 'pending'"),
    sum("SELECT COALESCE(SUM(amount), 0) FROM expense_claims WHERE status = 'pending'"),
    sum("SELECT COALESCE(SUM(amount), 0) FROM expense_claims WHERE status = 'approved'"),
    count("SELECT COUNT(*) FROM salary_advances WHERE status = 'pending'"),
    sum("SELECT COALESCE(SUM(amount), 0) FROM salary_advances WHERE status = 'pending'"),
    sum("SELECT COALESCE(SUM(amount), 0) FROM finance_transactions WHERE transaction_type = 'income' AND transaction_date >= ?", [monthStart]),
    sum("SELECT COALESCE(SUM(amount), 0) FROM finance_transactions WHERE transaction_type = 'expense' AND transaction_date >= ?", [monthStart]),
    count(
      `SELECT COUNT(*) FROM department_budgets b
       WHERE b.year = ? AND b.amount > 0 AND (
         SELECT COALESCE(SUM(t.amount), 0) FROM finance_transactions t
         WHERE t.transaction_type = 'expense' AND t.department_id = b.department_id
           AND (b.category_id IS NULL OR t.category_id = b.category_id)
           AND YEAR(t.transaction_date) = b.year AND (b.month IS NULL OR MONTH(t.transaction_date) = b.month)
       ) >= b.amount * 0.8`,
      [year],
    ),
    query<{ month: number; income: number; expense: number }>(
      `SELECT MONTH(transaction_date) AS month,
         SUM(CASE WHEN transaction_type = 'income' THEN amount ELSE 0 END) AS income,
         SUM(CASE WHEN transaction_type = 'expense' THEN amount ELSE 0 END) AS expense
       FROM finance_transactions WHERE YEAR(transaction_date) = ? GROUP BY MONTH(transaction_date)`,
      [year],
    ),
  ]);
  const byMonth = new Map(cash.map((c) => [Number(c.month), c]));
  return {
    last_payroll: last,
    payroll_cost_ytd: ytd,
    pending_claims: pc,
    pending_claims_amount: pca,
    approved_unpaid_amount: aup,
    pending_advances: pa,
    pending_advances_amount: paa,
    income_month: inc,
    expense_month: exp,
    budgets_over_80: budgets,
    monthly_cashflow: Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      income: Number(byMonth.get(i + 1)?.income ?? 0),
      expense: Number(byMonth.get(i + 1)?.expense ?? 0),
    })),
  };
}

// ------------------------------------------------------------------
// Quan tri he thong
// ------------------------------------------------------------------

export interface AdminStats {
  users_total: number;
  users_active: number;
  users_without_employee: number;
  logins_today: number;
  actions_today: number;
  roles_total: number;
  custom_roles: number;
  notifications_unread: number;
  headcount_trend: { month: string; total: number }[];
  attendance_rate: { date: string; rate: number }[];
  requests_by_month: { month: string; leave: number; overtime: number; expense: number; advance: number }[];
  activity_by_day: { date: string; total: number }[];
  payroll_trend: { code: string; gross: number; net: number }[];
}

/** Danh sach N thang gan nhat dang YYYY-MM (cu -> moi) */
function lastMonths(n: number, today: string): string[] {
  const [y, m] = today.split('-').map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export async function getAdminStats(): Promise<AdminStats> {
  const today = todayString();
  const months12 = lastMonths(12, today);
  const months6 = months12.slice(-6);
  const [
    usersTotal,
    usersActive,
    usersNoEmp,
    logins,
    actions,
    roles,
    customRoles,
    unread,
    hires,
    attendance,
    leave,
    overtime,
    expense,
    advance,
    activity,
    payroll,
  ] = await Promise.all([
    count('SELECT COUNT(*) FROM users'),
    count('SELECT COUNT(*) FROM users WHERE is_active = 1'),
    count('SELECT COUNT(*) FROM users WHERE is_active = 1 AND employee_id IS NULL'),
    count("SELECT COUNT(*) FROM audit_logs WHERE action = 'login' AND created_at >= ?", [today]),
    count('SELECT COUNT(*) FROM audit_logs WHERE created_at >= ?', [today]),
    count('SELECT COUNT(*) FROM roles'),
    count('SELECT COUNT(*) FROM roles WHERE is_system = 0'),
    count('SELECT COUNT(*) FROM notifications WHERE is_read = 0'),
    query<{ hire_date: string; termination_date: string | null }>('SELECT hire_date, termination_date FROM employees WHERE deleted_at IS NULL'),
    query<{ date: string; present: number }>(
      `SELECT work_date AS date, COUNT(*) AS present FROM attendance_records
       WHERE work_date >= DATE_SUB(?, INTERVAL 30 DAY) AND check_in_at IS NOT NULL GROUP BY work_date ORDER BY work_date`,
      [today],
    ),
    query<{ ym: string; c: number }>(
      "SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS c FROM leave_requests WHERE created_at >= ? GROUP BY ym",
      [`${months6[0]}-01`],
    ),
    query<{ ym: string; c: number }>(
      "SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS c FROM overtime_requests WHERE created_at >= ? GROUP BY ym",
      [`${months6[0]}-01`],
    ),
    query<{ ym: string; c: number }>(
      "SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS c FROM expense_claims WHERE created_at >= ? GROUP BY ym",
      [`${months6[0]}-01`],
    ),
    query<{ ym: string; c: number }>(
      "SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS c FROM salary_advances WHERE created_at >= ? GROUP BY ym",
      [`${months6[0]}-01`],
    ),
    query<{ d: string; c: number }>(
      "SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS d, COUNT(*) AS c FROM audit_logs WHERE created_at >= DATE_SUB(?, INTERVAL 13 DAY) GROUP BY d ORDER BY d",
      [today],
    ),
    query<{ code: string; total_gross: number; total_net: number }>(
      `SELECT code, total_gross, total_net FROM payroll_periods WHERE status IN ('calculated','approved','paid')
       ORDER BY year DESC, month DESC LIMIT 12`,
    ),
  ]);

  // Nhan su cuoi moi thang (12 thang)
  const headcountTrend = months12.map((ym) => {
    const [y, m] = ym.split('-').map(Number);
    const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const end = monthEnd > today ? today : monthEnd;
    const total = hires.filter((e) => e.hire_date <= end && (!e.termination_date || e.termination_date > end)).length;
    return { month: ym, total };
  });

  // Ty le chuyen can theo ngay = so nguoi cham cong / nhan su dang lam viec ngay do
  const attendanceRate = attendance.map((a) => {
    const active = hires.filter((e) => e.hire_date <= a.date && (!e.termination_date || e.termination_date > a.date)).length || 1;
    return { date: a.date, rate: Math.round((Number(a.present) / active) * 1000) / 10 };
  });

  const pick = (rows: { ym: string; c: number }[], ym: string): number => Number(rows.find((r) => r.ym === ym)?.c ?? 0);

  // Hoat dong he thong 14 ngay (dien du ngay khong co du lieu)
  const actMap = new Map(activity.map((a) => [a.d, Number(a.c)]));
  const activityDays: { date: string; total: number }[] = [];
  const base = new Date(`${today}T00:00:00Z`);
  for (let i = 13; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86400000).toISOString().slice(0, 10);
    activityDays.push({ date: d, total: actMap.get(d) ?? 0 });
  }

  return {
    users_total: usersTotal,
    users_active: usersActive,
    users_without_employee: usersNoEmp,
    logins_today: logins,
    actions_today: actions,
    roles_total: roles,
    custom_roles: customRoles,
    notifications_unread: unread,
    headcount_trend: headcountTrend,
    attendance_rate: attendanceRate,
    requests_by_month: months6.map((ym) => ({
      month: ym,
      leave: pick(leave, ym),
      overtime: pick(overtime, ym),
      expense: pick(expense, ym),
      advance: pick(advance, ym),
    })),
    activity_by_day: activityDays,
    payroll_trend: payroll
      .reverse()
      .map((p) => ({ code: p.code, gross: Number(p.total_gross), net: Number(p.total_net) })),
  };
}
