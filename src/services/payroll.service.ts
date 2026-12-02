import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { generateMonthlyCode } from '@/lib/codes';
import { execute, insertRow, paginate, query, queryOne, transaction, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import {
  buildPayrollVariables,
  compilePayrollComponents,
  componentAmount,
  evaluateFormulaSet,
  toComponentLines,
  type CompileResult,
  type EvaluationResult,
  type PayrollFormulaStats,
} from '@/lib/formula';
import { calculatePayslip } from '@/lib/payroll-calculator';
import { eachDate, isoWeekday, monthRange, parseDate } from '@/lib/workdays';
import type { EmploymentType, Paginated, PitMethod, SessionUser } from '@/types';
import type {
  AllowanceCalculationType,
  CalculationAdjustment,
  PayrollCalculationInput,
  PayrollCalculationResult,
  PayrollConfig,
  PayrollPeriod,
  PayrollPeriodWithStats,
  PayslipItem,
  PayslipWithEmployee,
} from '@/types/payroll';
import type { PayrollFormulaComponent } from '@/types/payroll-formula';
import type { PayrollPeriodInput, PayrollPeriodUpdateInput } from '@/validations/payroll';
import { lockMonth } from './attendance-lock.service';
import { approvedBonusLines, markBonusesPaid } from './bonus.service';
import { getPayrollConfig, getWorkWeekdays } from './settings.service';

// ============================================================
// Ky luong
// ============================================================

const SELECT_PERIOD = `
  SELECT pp.*, u.full_name AS approver_name,
    (SELECT COUNT(*) FROM payslips ps WHERE ps.payroll_period_id = pp.id) AS payslip_count
  FROM payroll_periods pp
  LEFT JOIN users u ON u.id = pp.approved_by`;

export interface PeriodFilter {
  year?: number;
  status?: string;
  page: number;
  pageSize: number;
}

export async function listPeriods(filter: PeriodFilter): Promise<Paginated<PayrollPeriodWithStats>> {
  const w = new WhereBuilder();
  w.add('pp.year = ?', filter.year);
  w.add('pp.status = ?', filter.status);
  return paginate<PayrollPeriodWithStats>(
    `${SELECT_PERIOD} ${w.sql()} ORDER BY pp.year DESC, pp.month DESC`,
    `SELECT COUNT(*) FROM payroll_periods pp ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getPeriod(id: number): Promise<PayrollPeriodWithStats> {
  const row = await queryOne<PayrollPeriodWithStats>(`${SELECT_PERIOD} WHERE pp.id = ?`, [id]);
  if (!row) throw new NotFoundError('Kỳ lương');
  return row;
}

/** Dem ngay lam viec chuan trong khoang (tru ngay le) */
async function countStandardDays(start: string, end: string, conn?: PoolConnection): Promise<number> {
  const weekdays = await getWorkWeekdays(conn);
  const holidays = await loadHolidays(start, end, conn);
  return eachDate(start, end).filter((d) => weekdays.includes(isoWeekday(parseDate(d))) && !holidays.has(d)).length;
}

export async function createPeriod(input: PayrollPeriodInput): Promise<number> {
  const code = `${input.year}-${String(input.month).padStart(2, '0')}`;
  const exists = await queryOne<{ id: number }>('SELECT id FROM payroll_periods WHERE code = ?', [code]);
  if (exists) throw new ConflictError(`Kỳ lương ${code} đã tồn tại`);
  const { start, end } = monthRange(input.year, input.month);
  const standard = input.standard_work_days ?? (await countStandardDays(start, end));
  return insertRow('payroll_periods', {
    code,
    name: `Lương tháng ${input.month}/${input.year}`,
    year: input.year,
    month: input.month,
    start_date: start,
    end_date: end,
    standard_work_days: standard,
    payment_date: input.payment_date,
    note: input.note,
    status: 'draft',
  });
}

export function assertEditable(period: PayrollPeriod): void {
  if (period.status !== 'draft' && period.status !== 'calculated') {
    throw new ConflictError('Kỳ lương đã được duyệt hoặc chi trả, không thể thay đổi');
  }
}

export async function updatePeriod(id: number, input: PayrollPeriodUpdateInput): Promise<void> {
  assertEditable(await getPeriod(id));
  await updateRow('payroll_periods', id, { ...input });
}

export async function deletePeriod(id: number): Promise<void> {
  assertEditable(await getPeriod(id));
  await transaction(async (conn) => {
    await execute("UPDATE salary_advances SET deducted_period_id = NULL WHERE deducted_period_id = ? AND status = 'approved'", [id], conn);
    await execute('UPDATE rewards_disciplines SET payroll_period_id = NULL WHERE payroll_period_id = ?', [id], conn);
    await execute('DELETE FROM payroll_periods WHERE id = ?', [id], conn);
  });
}

// ============================================================
// Tinh luong
// ============================================================

interface PayrollEmployeeRow {
  id: number;
  full_name: string;
  department_id: number | null;
  base_salary: number;
  insurance_salary: number | null;
  employment_type: EmploymentType;
  pit_method: PitMethod;
  is_union_member: boolean;
  hire_date: string;
  termination_date: string | null;
}

interface LeaveRow {
  employee_id: number;
  start_date: string;
  end_date: string;
  start_session: 'full' | 'morning' | 'afternoon';
  end_session: 'full' | 'morning' | 'afternoon';
  is_paid: boolean;
}

interface AllowanceRow {
  employee_id: number;
  code: string;
  name: string;
  amount: number;
  is_taxable: boolean;
  is_insurable: boolean;
  tax_exempt_limit: number;
  calculation_type: AllowanceCalculationType;
}

/** Ngay le huong luong / khong huong luong trong khoang */
async function loadHolidays(start: string, end: string, conn?: PoolConnection, paidOnly = false): Promise<Set<string>> {
  const rows = await query<{ holiday_date: string; is_recurring: boolean; is_paid: boolean }>(
    'SELECT holiday_date, is_recurring, is_paid FROM holidays WHERE (holiday_date BETWEEN ? AND ?) OR is_recurring = 1',
    [start, end],
    conn,
  );
  const set = new Set<string>();
  const y1 = Number(start.slice(0, 4));
  const y2 = Number(end.slice(0, 4));
  for (const r of rows) {
    if (paidOnly && !r.is_paid) continue;
    if (r.is_recurring) {
      for (let y = y1; y <= y2; y++) {
        const d = `${y}${r.holiday_date.slice(4, 10)}`;
        if (d >= start && d <= end) set.add(d);
      }
    } else {
      set.add(r.holiday_date.slice(0, 10));
    }
  }
  return set;
}

/** Kiem tra cot co ton tai (dung cho tich hop voi module tuy chon) */
async function columnExists(table: string, column: string, conn?: PoolConnection): Promise<boolean> {
  const rows = await query<{ c: number }>(
    'SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [table, column],
    conn,
  );
  return Number(rows[0]?.c ?? 0) > 0;
}

function maxDate(a: string, b: string): string {
  return a > b ? a : b;
}
function minDate(a: string, b: string): string {
  return a < b ? a : b;
}

/** So ngay nghi cua 1 don nam trong khoang [from, to], chi tinh ngay lam viec */
function leaveDaysInRange(leave: LeaveRow, from: string, to: string, workingDays: Set<string>): number {
  const s = maxDate(leave.start_date, from);
  const e = minDate(leave.end_date, to);
  if (s > e) return 0;
  let total = 0;
  for (const d of eachDate(s, e)) {
    if (!workingDays.has(d)) continue;
    let value = 1;
    if (d === leave.start_date && leave.start_session !== 'full') value = 0.5;
    else if (d === leave.end_date && leave.end_session !== 'full') value = 0.5;
    total += value;
  }
  return total;
}

function groupBy<T extends { employee_id: number }>(rows: T[]): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const r of rows) {
    const list = map.get(r.employee_id);
    if (list) list.push(r);
    else map.set(r.employee_id, [r]);
  }
  return map;
}

export interface CalculationSummary {
  payslip_count: number;
  total_gross: number;
  total_net: number;
  total_employer_cost: number;
}

/** Du lieu da nap de tinh luong cho 1 nhan vien trong ky */
export interface EmployeePayrollContext {
  employee: { id: number; full_name: string; department_id: number | null };
  input: PayrollCalculationInput;
  paid_leave_days: number;
  unpaid_leave_days: number;
  holiday_days: number;
  bonus: number;
  penalty: number;
  advance: number;
  /** So lieu bo sung cho bien cong thuc (chuyen can, tham nien) */
  stats: PayrollFormulaStats;
}

/**
 * Nap toan bo du lieu dau vao tinh luong cua ky (cham cong, nghi phep, OT, phu cap, thuong, tam ung...).
 * Dung chung cho tinh luong ca ky va chay thu cong thuc cho 1 nhan vien (employeeId).
 */
export async function loadPayrollContexts(
  period: PayrollPeriod,
  conn: PoolConnection,
  employeeId?: number,
): Promise<{ config: PayrollConfig; contexts: EmployeePayrollContext[] }> {
  const { id, start_date: start, end_date: end } = period;
  const config = await getPayrollConfig(conn);
  const weekdays = await getWorkWeekdays(conn);
  const allHolidays = await loadHolidays(start, end, conn);
  const paidHolidays = await loadHolidays(start, end, conn, true);
  const periodDays = eachDate(start, end);
  const isWorkWeekday = (d: string): boolean => weekdays.includes(isoWeekday(parseDate(d)));
  const workingDays = new Set(periodDays.filter((d) => isWorkWeekday(d) && !allHolidays.has(d)));

  const employees = await query<PayrollEmployeeRow>(
    `SELECT id, full_name, department_id, base_salary, insurance_salary, employment_type, pit_method, is_union_member,
            hire_date, termination_date
     FROM employees
     WHERE deleted_at IS NULL AND hire_date <= ? AND (termination_date IS NULL OR termination_date >= ?) ${employeeId ? 'AND id = ?' : ''}
     ORDER BY employee_code`,
    employeeId ? [end, start, employeeId] : [end, start],
    conn,
  );

  const attendance = new Map<number, number>(
    (
      await query<{ employee_id: number; days: number }>(
        `SELECT employee_id, COALESCE(SUM(work_day_value), 0) AS days FROM attendance_records
         WHERE work_date BETWEEN ? AND ? GROUP BY employee_id`,
        [start, end],
        conn,
      )
    ).map((r) => [r.employee_id, Number(r.days)]),
  );

  // Chuyen can: so lan / so phut di muon, ve som (bien cong thuc SO_LAN_DI_MUON, PHUT_DI_MUON...)
  const punctuality = new Map<number, { late_count: number; late_minutes: number; early_count: number; early_minutes: number }>(
    (
      await query<{ employee_id: number; late_count: number; late_minutes: number; early_count: number; early_minutes: number }>(
        `SELECT employee_id,
           SUM(CASE WHEN late_minutes > 0 THEN 1 ELSE 0 END) AS late_count, COALESCE(SUM(late_minutes), 0) AS late_minutes,
           SUM(CASE WHEN early_leave_minutes > 0 THEN 1 ELSE 0 END) AS early_count, COALESCE(SUM(early_leave_minutes), 0) AS early_minutes
         FROM attendance_records WHERE work_date BETWEEN ? AND ? GROUP BY employee_id`,
        [start, end],
        conn,
      )
    ).map((r) => [
      r.employee_id,
      {
        late_count: Number(r.late_count),
        late_minutes: Number(r.late_minutes),
        early_count: Number(r.early_count),
        early_minutes: Number(r.early_minutes),
      },
    ]),
  );

  const leaves = groupBy(
    await query<LeaveRow>(
      `SELECT lr.employee_id, lr.start_date, lr.end_date, lr.start_session, lr.end_session, lt.is_paid
       FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.status = 'approved' AND lr.start_date <= ? AND lr.end_date >= ?`,
      [end, start],
      conn,
    ),
  );

  // OT da quy doi thanh nghi bu (module nghi bu - neu co cot compensate_with_leave) khong tra tien
  const otCompExclusion = (await columnExists('overtime_requests', 'compensate_with_leave', conn)) ? 'AND compensate_with_leave = 0' : '';
  const overtime = groupBy(
    await query<{ employee_id: number; hours: number; rate_multiplier: number }>(
      `SELECT employee_id, hours, rate_multiplier FROM overtime_requests
       WHERE status = 'approved' AND work_date BETWEEN ? AND ? ${otCompExclusion}`,
      [start, end],
      conn,
    ),
  );
  // Don cong tac da duyet: tinh la ngay cong vao nhung ngay lam viec KHONG co ban ghi cham cong
  // (module cong tac khong ghi attendance_records; neu nhan vien van cham cong thi khong tinh trung).
  const hasTrips = await columnExists('business_trips', 'id', conn);
  const trips = groupBy(
    hasTrips
      ? await query<LeaveRow>(
          `SELECT employee_id, start_date, end_date, start_session, end_session, 1 AS is_paid FROM business_trips
           WHERE status IN ('approved','completed') AND start_date <= ? AND end_date >= ?`,
          [end, start],
          conn,
        )
      : [],
  );
  const attendedDates = new Set(
    (
      await query<{ employee_id: number; work_date: string }>(
        'SELECT employee_id, work_date FROM attendance_records WHERE work_date BETWEEN ? AND ? AND work_day_value > 0',
        [start, end],
        conn,
      )
    ).map((r) => `${r.employee_id}|${String(r.work_date).slice(0, 10)}`),
  );

  const allowances = groupBy(
    await query<AllowanceRow>(
      `SELECT ea.employee_id, t.code, t.name, ea.amount, t.is_taxable, t.is_insurable, t.tax_exempt_limit, t.calculation_type
       FROM employee_allowances ea JOIN allowance_types t ON t.id = ea.allowance_type_id
       WHERE t.is_active = 1 AND ea.effective_from <= ? AND (ea.effective_to IS NULL OR ea.effective_to >= ?)`,
      [end, start],
      conn,
    ),
  );

  const rewards = new Map<number, { bonus: number; penalty: number }>();
  for (const r of await query<{ employee_id: number; record_type: 'reward' | 'discipline'; total: number }>(
    `SELECT employee_id, record_type, SUM(amount) AS total FROM rewards_disciplines
     WHERE include_in_payroll = 1 AND decision_date BETWEEN ? AND ? AND (payroll_period_id IS NULL OR payroll_period_id = ?)
     GROUP BY employee_id, record_type`,
    [start, end, id],
    conn,
  )) {
    const cur = rewards.get(r.employee_id) ?? { bonus: 0, penalty: 0 };
    if (r.record_type === 'reward') cur.bonus += Number(r.total);
    else cur.penalty += Number(r.total);
    rewards.set(r.employee_id, cur);
  }

  // Tam ung chua khau tru (hoac dang gan voi chinh ky nay - de chay thu khong bi thieu)
  const advances = new Map<number, number>(
    (
      await query<{ employee_id: number; total: number }>(
        `SELECT employee_id, SUM(amount) AS total FROM salary_advances
         WHERE status = 'approved' AND (deducted_period_id IS NULL OR deducted_period_id = ?) AND request_date <= ?
         GROUP BY employee_id`,
        [id, end],
        conn,
      )
    ).map((r) => [r.employee_id, Number(r.total)]),
  );

  const dependents = new Map<number, number>(
    (
      await query<{ employee_id: number; total: number }>(
        `SELECT employee_id, COUNT(*) AS total FROM employee_dependents
         WHERE is_tax_dependent = 1 AND (deduction_from IS NULL OR deduction_from <= ?) AND (deduction_to IS NULL OR deduction_to >= ?)
         GROUP BY employee_id`,
        [end, start],
        conn,
      )
    ).map((r) => [r.employee_id, Number(r.total)]),
  );

  const contracts = new Map<number, { salary_rate: number; insurance_salary: number | null }>();
  for (const c of await query<{ employee_id: number; salary_rate: number; insurance_salary: number | null }>(
    `SELECT c.employee_id, c.salary_rate, c.insurance_salary FROM contracts c
     WHERE c.status = 'active' AND c.start_date <= ? AND (c.end_date IS NULL OR c.end_date >= ?)
     ORDER BY c.start_date ASC`,
    [end, start],
    conn,
  )) {
    contracts.set(c.employee_id, { salary_rate: Number(c.salary_rate), insurance_salary: c.insurance_salary });
  }

  // Dieu chinh thu cong (giu nguyen khi tinh lai)
  const adjustments = groupBy(
    await query<CalculationAdjustment & { employee_id: number }>(
      `SELECT employee_id, adjustment_type, name, amount, is_taxable FROM payroll_adjustments
       WHERE payroll_period_id = ? ORDER BY id`,
      [id],
      conn,
    ),
  );
  // Thuong da duyet gan voi ky nay (thang 13, KPI, hoa hong...) -> cong them vao phieu luong
  const bonusLines = await approvedBonusLines(id, conn);

  const contexts = employees.map((emp): EmployeePayrollContext => {
    // Khoang thoi gian lam viec cua nhan vien trong ky
    const empStart = maxDate(start, emp.hire_date.slice(0, 10));
    const empEnd = emp.termination_date ? minDate(end, emp.termination_date.slice(0, 10)) : end;
    const empWorkingDays = new Set([...workingDays].filter((d) => d >= empStart && d <= empEnd));
    const tripDayPool = new Set([...empWorkingDays].filter((d) => !attendedDates.has(`${emp.id}|${d}`)));
    const tripDays = (trips.get(emp.id) ?? []).reduce((sum, tr) => sum + leaveDaysInRange(tr, empStart, empEnd, tripDayPool), 0);
    const holidayDays = periodDays.filter((d) => d >= empStart && d <= empEnd && isWorkWeekday(d) && paidHolidays.has(d)).length;

    let paidLeave = 0;
    let unpaidLeave = 0;
    for (const lv of leaves.get(emp.id) ?? []) {
      const days = leaveDaysInRange(lv, empStart, empEnd, empWorkingDays);
      if (lv.is_paid) paidLeave += days;
      else unpaidLeave += days;
    }

    const empAllowances = allowances.get(emp.id) ?? [];
    const contract = contracts.get(emp.id);
    const noInsurance = emp.employment_type === 'intern' || emp.employment_type === 'contractor';
    const insurableAllowances = empAllowances.filter((a) => a.is_insurable).reduce((s, a) => s + Number(a.amount), 0);
    const insuranceSalary = noInsurance
      ? 0
      : Number(emp.insurance_salary ?? contract?.insurance_salary ?? Number(emp.base_salary) + insurableAllowances);
    const rw = rewards.get(emp.id) ?? { bonus: 0, penalty: 0 };
    const advance = advances.get(emp.id) ?? 0;

    const input: PayrollCalculationInput = {
      base_salary: Number(emp.base_salary),
      insurance_salary: insuranceSalary,
      salary_rate: contract?.salary_rate ?? 100,
      standard_work_days: Number(period.standard_work_days),
      actual_work_days: (attendance.get(emp.id) ?? 0) + tripDays,
      paid_leave_days: paidLeave,
      unpaid_leave_days: unpaidLeave,
      holiday_days: holidayDays,
      overtime: (overtime.get(emp.id) ?? []).map((o) => ({ hours: Number(o.hours), multiplier: Number(o.rate_multiplier) })),
      allowances: empAllowances.map((a) => ({
        code: a.code,
        name: a.name,
        amount: Number(a.amount),
        is_taxable: a.is_taxable,
        tax_exempt_limit: Number(a.tax_exempt_limit),
        calculation_type: a.calculation_type,
      })),
      bonus: rw.bonus,
      penalty: rw.penalty,
      advance,
      other_deductions: 0,
      adjustments: [
        ...(adjustments.get(emp.id) ?? []).map((a) => ({
          adjustment_type: a.adjustment_type,
          name: a.name,
          amount: Number(a.amount),
          is_taxable: Boolean(a.is_taxable),
        })),
        ...(bonusLines.get(emp.id) ?? []),
      ],
      dependents_count: dependents.get(emp.id) ?? 0,
      is_union_member: emp.is_union_member,
      pit_method: emp.pit_method,
    };
    const punct = punctuality.get(emp.id) ?? { late_count: 0, late_minutes: 0, early_count: 0, early_minutes: 0 };
    return {
      employee: { id: emp.id, full_name: emp.full_name, department_id: emp.department_id },
      input,
      paid_leave_days: paidLeave,
      unpaid_leave_days: unpaidLeave,
      holiday_days: holidayDays,
      bonus: rw.bonus,
      penalty: rw.penalty,
      advance,
      stats: { ...punct, hire_date: emp.hire_date.slice(0, 10), period_end: end },
    };
  });

  return { config, contexts };
}

/** Bo cong thuc da bien dich, san sang ap cho tung nhan vien */
export interface ActiveFormulaSet {
  version: { id: number; name: string };
  components: PayrollFormulaComponent[];
  compiled: CompileResult;
}

/**
 * Xac dinh phien ban cong thuc cho ky luong:
 * - ky da gan phien ban -> dung dung phien ban do (co dinh)
 * - chua gan -> phien ban moi nhat co effective_from <= ngay cuoi ky
 */
export async function resolveFormulaVersion(
  period: Pick<PayrollPeriod, 'end_date' | 'formula_version_id'>,
  conn?: PoolConnection,
): Promise<{ id: number; name: string } | null> {
  if (period.formula_version_id) {
    const pinned = await queryOne<{ id: number; name: string }>(
      'SELECT id, name FROM payroll_formula_versions WHERE id = ?',
      [period.formula_version_id],
      conn,
    );
    if (pinned) return pinned;
  }
  return queryOne<{ id: number; name: string }>(
    'SELECT id, name FROM payroll_formula_versions WHERE effective_from <= ? ORDER BY effective_from DESC, id DESC LIMIT 1',
    [period.end_date],
    conn,
  );
}

/** Nap va bien dich cac thanh phan dang bat cua phien ban; nem loi neu bo cong thuc chua hop le */
export async function loadActiveFormulaSet(version: { id: number; name: string }, conn?: PoolConnection): Promise<ActiveFormulaSet | null> {
  const components = await query<PayrollFormulaComponent>(
    'SELECT * FROM payroll_formula_components WHERE version_id = ? AND is_active = 1 ORDER BY sort_order, id',
    [version.id],
    conn,
  );
  if (components.length === 0) return null;
  const compiled = compilePayrollComponents(components);
  if (!compiled.ok) {
    const issue = compiled.components.find((c) => c.error);
    const detail = issue ? ` ở thành phần ${issue.code}: ${issue.error!.message}` : compiled.setErrors[0] ? `: ${compiled.setErrors[0]}` : '';
    throw new AppError(
      `Bộ công thức "${version.name}" đang có lỗi${detail}. Vui lòng sửa tại mục Công thức lương trước khi tính lương.`,
      422,
    );
  }
  return { version, components, compiled };
}

export interface FormulaApplication {
  /** Ket qua tinh luong co ban (chua co thanh phan cong thuc) */
  base: PayrollCalculationResult;
  /** Ket qua cuoi cung */
  result: PayrollCalculationResult;
  variables: Record<string, number>;
  evaluation: EvaluationResult | null;
}

/**
 * Tinh phieu luong co ap thanh phan cong thuc:
 *   1. tinh luong co ban (nhu truoc day) -> lay cac bien LUONG_THEO_CONG, PHU_CAP, TONG_THU_NHAP...
 *   2. tinh cac thanh phan theo thu tu topo
 *   3. tinh lai phieu luong voi cac thanh phan (thue, BH, thuc linh cap nhat theo co chiu thue / dong BH)
 * Khong co bo cong thuc -> ket qua giong het cach tinh cu.
 */
export function applyFormulaSet(ctx: EmployeePayrollContext, config: PayrollConfig, set: ActiveFormulaSet | null): FormulaApplication {
  const base = calculatePayslip(ctx.input, config);
  const variables = buildPayrollVariables(ctx.input, base, config, ctx.stats);
  if (!set) return { base, result: base, variables, evaluation: null };
  const evaluation = evaluateFormulaSet(set.compiled, variables);
  const lines = toComponentLines(set.components, evaluation);
  return { base, result: calculatePayslip(ctx.input, config, lines), variables, evaluation };
}

/** Tinh (lai) luong cho toan bo nhan vien trong ky */
export async function calculatePeriod(id: number): Promise<CalculationSummary> {
  const period = await getPeriod(id);
  assertEditable(period);
  const { end_date: end } = period;

  return transaction(async (conn) => {
    // Xoa du lieu tinh truoc do
    await execute('DELETE FROM payslips WHERE payroll_period_id = ?', [id], conn);
    await execute("UPDATE salary_advances SET deducted_period_id = NULL WHERE deducted_period_id = ? AND status = 'approved'", [id], conn);

    const { config, contexts } = await loadPayrollContexts(period, conn);

    // Phien ban cong thuc: gan co dinh vao ky o lan tinh dau tien
    const version = await resolveFormulaVersion(period, conn);
    if (version && period.formula_version_id !== version.id) {
      await execute('UPDATE payroll_periods SET formula_version_id = ? WHERE id = ?', [version.id, id], conn);
    }
    const formulaSet = version ? await loadActiveFormulaSet(version, conn) : null;

    const summary: CalculationSummary = { payslip_count: 0, total_gross: 0, total_net: 0, total_employer_cost: 0 };

    for (const ctx of contexts) {
      const { employee: emp, input, advance } = ctx;
      const { result, evaluation } = applyFormulaSet(ctx, config, formulaSet);
      const failed = evaluation?.steps.find((s) => s.error);
      if (failed) {
        throw new AppError(
          `Không tính được thành phần "${failed.code}" cho nhân viên ${emp.full_name}: ${failed.error!.message}. Hãy dùng chức năng Chạy thử ở mục Công thức lương để kiểm tra.`,
          422,
        );
      }

      const payslipId = await insertRow(
        'payslips',
        {
          payroll_period_id: id,
          employee_id: emp.id,
          department_id: emp.department_id,
          base_salary: input.base_salary,
          insurance_salary: result.insurance_base,
          salary_rate: input.salary_rate,
          standard_work_days: input.standard_work_days,
          actual_work_days: input.actual_work_days,
          paid_leave_days: ctx.paid_leave_days,
          unpaid_leave_days: ctx.unpaid_leave_days,
          holiday_days: ctx.holiday_days,
          overtime_hours: input.overtime.reduce((s, o) => s + o.hours, 0),
          salary_by_workdays: result.salary_by_workdays,
          overtime_pay: result.overtime_pay,
          overtime_tax_exempt: result.overtime_tax_exempt,
          total_allowances: result.total_allowances,
          taxable_allowances: result.taxable_allowances,
          bonus: ctx.bonus,
          other_earnings: result.other_earnings,
          gross_income: result.gross_income,
          social_insurance: result.social_insurance,
          health_insurance: result.health_insurance,
          unemployment_insurance: result.unemployment_insurance,
          union_fee: result.union_fee,
          employer_social_insurance: result.employer_social_insurance,
          employer_health_insurance: result.employer_health_insurance,
          employer_unemployment_insurance: result.employer_unemployment_insurance,
          employer_union_fee: result.employer_union_fee,
          dependents_count: input.dependents_count,
          pit_method: input.pit_method,
          personal_deduction: result.personal_deduction,
          dependent_deduction: result.dependent_deduction,
          taxable_income: result.taxable_income,
          personal_income_tax: result.personal_income_tax,
          penalty_deduction: ctx.penalty,
          advance_deduction: advance,
          other_deductions: result.other_deductions,
          net_salary: result.net_salary,
          formula_version_id: formulaSet ? formulaSet.version.id : null,
          status: 'draft',
        },
        conn,
      );

      if (result.items.length) {
        const placeholders = result.items.map(() => '(?, ?, ?, ?, ?, ?)').join(', ');
        await execute(
          `INSERT INTO payslip_items (payslip_id, item_type, code, name, amount, sort_order) VALUES ${placeholders}`,
          result.items.flatMap((it) => [payslipId, it.item_type, it.code, it.name, it.amount, it.sort_order]),
          conn,
        );
      }

      // Anh chup gia tri tung thanh phan cong thuc (ke ca info va gia tri 0) de doi chieu ve sau
      if (formulaSet && evaluation && evaluation.steps.length) {
        const byCode = new Map(formulaSet.components.map((c) => [c.code, c]));
        const rows = evaluation.steps.map((s, i) => {
          const c = byCode.get(s.code)!;
          const value = s.value ?? 0;
          return [payslipId, c.code, c.name, c.kind, c.formula, value, componentAmount(c.kind, value), i];
        });
        await execute(
          `INSERT INTO payslip_component_values (payslip_id, component_code, component_name, kind, formula, value, amount, sort_order)
           VALUES ${rows.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
          rows.flat(),
          conn,
        );
      }

      if (advance > 0) {
        await execute(
          `UPDATE salary_advances SET deducted_period_id = ?
           WHERE employee_id = ? AND status = 'approved' AND deducted_period_id IS NULL AND request_date <= ?`,
          [id, emp.id, end],
          conn,
        );
      }

      summary.payslip_count++;
      summary.total_gross += result.gross_income;
      summary.total_net += result.net_salary;
      summary.total_employer_cost += result.employer_cost;
    }

    await execute(
      `UPDATE payroll_periods SET status = 'calculated', calculated_at = NOW(), total_gross = ?, total_net = ?, total_employer_cost = ?
       WHERE id = ?`,
      [summary.total_gross, summary.total_net, summary.total_employer_cost, id],
      conn,
    );
    return summary;
  });
}

// ============================================================
// Duyet & chi tra
// ============================================================

export async function approvePeriod(id: number, user: SessionUser): Promise<void> {
  const period = await getPeriod(id);
  if (period.status !== 'calculated') throw new ConflictError('Chỉ duyệt được kỳ lương đã tính');
  if (period.payslip_count === 0) throw new AppError('Kỳ lương chưa có phiếu lương nào', 422);
  const employeeIds = await transaction(async (conn) => {
    await execute(
      "UPDATE payroll_periods SET status = 'approved', approved_by = ?, approved_at = NOW() WHERE id = ?",
      [user.id, id],
      conn,
    );
    await execute("UPDATE payslips SET status = 'confirmed' WHERE payroll_period_id = ?", [id], conn);
    // Khoa so cham cong thang nay de so lieu tinh luong khong bi sua sau khi duyet
    await lockMonth(period.year, period.month, user.id, 'Tự động khóa khi duyệt bảng lương', conn);
    await execute(
      `UPDATE rewards_disciplines SET payroll_period_id = ?
       WHERE include_in_payroll = 1 AND payroll_period_id IS NULL AND decision_date BETWEEN ? AND ?
         AND employee_id IN (SELECT employee_id FROM payslips WHERE payroll_period_id = ?)`,
      [id, period.start_date, period.end_date, id],
      conn,
    );
    return (await query<{ employee_id: number }>('SELECT employee_id FROM payslips WHERE payroll_period_id = ?', [id], conn)).map(
      (r) => r.employee_id,
    );
  });
  for (const empId of employeeIds) {
    await notifyEmployee(empId, {
      title: `Phiếu lương ${period.name} đã được phát hành`,
      message: 'Bạn có thể xem chi tiết phiếu lương trong mục Phiếu lương của tôi.',
      link: '/payroll/my-payslips',
      type: 'info',
    });
  }
}

export async function payPeriod(id: number, user: SessionUser): Promise<void> {
  const period = await getPeriod(id);
  if (period.status !== 'approved') throw new ConflictError('Chỉ chi trả được kỳ lương đã duyệt');
  const employeeIds = await transaction(async (conn) => {
    await execute("UPDATE payroll_periods SET status = 'paid', paid_at = NOW() WHERE id = ?", [id], conn);
    await execute("UPDATE payslips SET status = 'paid' WHERE payroll_period_id = ?", [id], conn);
    await execute("UPDATE salary_advances SET status = 'deducted' WHERE deducted_period_id = ? AND status = 'approved'", [id], conn);
    await markBonusesPaid(id, conn);
    const category = await queryOne<{ id: number }>(
      "SELECT id FROM expense_categories WHERE code IN ('SALARY','LUONG') AND category_type = 'expense' LIMIT 1",
      [],
      conn,
    );
    const txnNo = await generateMonthlyCode('TXN', 'finance_transactions', 'transaction_no', conn);
    await insertRow(
      'finance_transactions',
      {
        transaction_no: txnNo,
        transaction_type: 'expense',
        category_id: category?.id ?? null,
        amount: period.total_net,
        transaction_date: new Date().toISOString().slice(0, 10),
        payment_method: 'bank_transfer',
        description: `Chi trả ${period.name}`,
        reference_type: 'payroll',
        reference_id: id,
        created_by: user.id,
      },
      conn,
    );
    return (await query<{ employee_id: number }>('SELECT employee_id FROM payslips WHERE payroll_period_id = ?', [id], conn)).map(
      (r) => r.employee_id,
    );
  });
  for (const empId of employeeIds) {
    await notifyEmployee(empId, {
      title: `Đã chi trả ${period.name}`,
      message: 'Lương đã được chuyển vào tài khoản của bạn.',
      link: '/payroll/my-payslips',
      type: 'success',
    });
  }
}

// ============================================================
// Phieu luong
// ============================================================

const SELECT_PAYSLIP = `
  SELECT ps.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, p.name AS position_name,
    pp.code AS period_code, pp.name AS period_name, e.bank_name, e.bank_account_no
  FROM payslips ps
  JOIN employees e ON e.id = ps.employee_id
  JOIN payroll_periods pp ON pp.id = ps.payroll_period_id
  LEFT JOIN departments d ON d.id = ps.department_id
  LEFT JOIN positions p ON p.id = e.position_id`;

export interface PayslipFilter {
  search?: string;
  department_id?: number;
}

export async function listPayslips(periodId: number, filter: PayslipFilter = {}): Promise<PayslipWithEmployee[]> {
  const w = new WhereBuilder();
  w.raw('ps.payroll_period_id = ?', periodId);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  w.add('ps.department_id = ?', filter.department_id);
  return query<PayslipWithEmployee>(`${SELECT_PAYSLIP} ${w.sql()} ORDER BY e.employee_code`, w.params);
}

export interface PayslipDetail {
  payslip: PayslipWithEmployee;
  items: PayslipItem[];
}

/**
 * Lay chi tiet phieu luong.
 * Nguoi khong co quyen quan ly luong chi xem duoc phieu cua minh va khi phieu khong con o trang thai nhap.
 */
export async function getPayslip(id: number, viewer: SessionUser, canManage: boolean): Promise<PayslipDetail> {
  const payslip = await queryOne<PayslipWithEmployee>(`${SELECT_PAYSLIP} WHERE ps.id = ?`, [id]);
  if (!payslip) throw new NotFoundError('Phiếu lương');
  if (!canManage && (payslip.employee_id !== viewer.employee_id || payslip.status === 'draft')) {
    throw new ForbiddenError('Bạn không có quyền xem phiếu lương này');
  }
  const items = await query<PayslipItem>('SELECT * FROM payslip_items WHERE payslip_id = ? ORDER BY sort_order', [id]);
  return { payslip, items };
}

/** Phieu luong cua 1 nhan vien (da phat hanh) */
export async function listMyPayslips(employeeId: number): Promise<PayslipWithEmployee[]> {
  return query<PayslipWithEmployee>(
    `${SELECT_PAYSLIP} WHERE ps.employee_id = ? AND ps.status <> 'draft' ORDER BY pp.year DESC, pp.month DESC`,
    [employeeId],
  );
}

function csvCell(value: string | number | null): string {
  const s = value === null ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Xuat danh sach chuyen khoan luong (CSV, UTF-8 BOM de mo bang Excel) */
export async function exportPeriodCsv(periodId: number): Promise<{ filename: string; content: string }> {
  const period = await getPeriod(periodId);
  const rows = await query<{
    employee_code: string;
    full_name: string;
    department_name: string | null;
    bank_name: string | null;
    bank_account_no: string | null;
    bank_account_name: string | null;
    gross_income: number;
    personal_income_tax: number;
    net_salary: number;
  }>(
    `SELECT e.employee_code, e.full_name, d.name AS department_name, e.bank_name, e.bank_account_no, e.bank_account_name,
       ps.gross_income, ps.personal_income_tax, ps.net_salary
     FROM payslips ps JOIN employees e ON e.id = ps.employee_id LEFT JOIN departments d ON d.id = ps.department_id
     WHERE ps.payroll_period_id = ? ORDER BY e.employee_code`,
    [periodId],
  );
  const header = ['STT', 'Mã NV', 'Họ tên', 'Phòng ban', 'Ngân hàng', 'Số tài khoản', 'Chủ tài khoản', 'Tổng thu nhập', 'Thuế TNCN', 'Thực lĩnh'];
  const lines = [header.join(',')];
  rows.forEach((r, i) => {
    lines.push(
      [
        i + 1,
        r.employee_code,
        r.full_name,
        r.department_name,
        r.bank_name,
        r.bank_account_no,
        r.bank_account_name ?? r.full_name,
        r.gross_income,
        r.personal_income_tax,
        r.net_salary,
      ]
        .map((v) => csvCell(v ?? null))
        .join(','),
    );
  });
  return { filename: `bang-luong-${period.code}.csv`, content: `﻿${lines.join('\r\n')}` };
}
