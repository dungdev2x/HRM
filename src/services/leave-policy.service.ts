import 'server-only';
import { execute, getPool, insertRow, query, queryOne, transaction, type Queryable } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { addDays, countWorkdays, minDate } from '@/lib/leave-policy/dates';
import { LEGAL_DEFAULT_POLICY } from '@/lib/leave-policy/defaults';
import { computeCarryExpiry, computeEntitlement, computeRollover, formatDays } from '@/lib/leave-policy/engine';
import type { AccrualPolicy, BalanceLedger, EntitlementBreakdown, PolicyEmployee } from '@/lib/leave-policy/types';
import type { LeaveBalance, LeaveType } from '@/types';
import type { AccrualPolicyInput, ServiceAdjustmentInput } from '@/validations/leave-policy';
import { getWorkWeekdays } from './settings.service';

/** Ma loai nghi khong luong: dung de tru thoi gian lam viec khi vuot han muc (Dieu 65 ND 145/2020) */
export const UNPAID_LEAVE_CODE = 'UNPAID';

/* ------------------------------------------------------------------ */
/* Kieu                                                                */
/* ------------------------------------------------------------------ */

export interface AccrualPolicyRow extends AccrualPolicy {
  id: number;
  leave_type_id: number;
  leave_type_name?: string;
  effective_year: number;
  name: string;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Ban ghi leave_balances kem cac cot cua chinh sach (migration 053) */
export interface PolicyBalanceRow extends LeaveBalance {
  annual_entitlement_days: number | null;
  accrual_policy_id: number | null;
  accrual_calculated_at: string | null;
  carry_over_expires_on: string | null;
  carry_over_expired_days: number;
  carry_over_processed_at: string | null;
  balance_flag: string | null;
}

export interface PolicyEmployeeRow {
  id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
  status: string;
  hire_date: string;
  termination_date: string | null;
  probation_end_date: string | null;
}

interface EmployeeContext {
  employee: PolicyEmployeeRow;
  input: PolicyEmployee;
  balance: PolicyBalanceRow | null;
  ledger: BalanceLedger;
}

export interface ServiceAdjustmentRow {
  id: number;
  employee_id: number;
  months: number;
  reason: string;
  created_at: string;
  created_by_name: string | null;
}

/* ------------------------------------------------------------------ */
/* Chinh sach                                                          */
/* ------------------------------------------------------------------ */

const NUM_COLS = [
  'base_days', 'seniority_step_years', 'seniority_bonus_days', 'month_min_days', 'carry_over_max_days', 'unpaid_grace_days', 'max_negative_days',
] as const;

function normalizePolicy(row: AccrualPolicyRow): AccrualPolicyRow {
  const out = { ...row };
  for (const c of NUM_COLS) (out as Record<string, unknown>)[c] = Number(row[c]);
  out.carry_over_expiry_month = row.carry_over_expiry_month === null ? null : Number(row.carry_over_expiry_month);
  out.carry_over_expiry_day = row.carry_over_expiry_day === null ? null : Number(row.carry_over_expiry_day);
  return out;
}

/** Chi lay cac tham so tinh toan (bo id, ten...) */
export function toEnginePolicy(row: AccrualPolicy): AccrualPolicy {
  const keys = Object.keys(LEGAL_DEFAULT_POLICY) as (keyof AccrualPolicy)[];
  return Object.fromEntries(keys.map((k) => [k, row[k]])) as unknown as AccrualPolicy;
}

/** Chinh sach dang hieu luc cho loai phep trong nam (phien ban co nam hieu luc lon nhat <= year) */
export async function getEffectivePolicy(leaveTypeId: number, year: number, conn: Queryable = getPool()): Promise<AccrualPolicyRow | null> {
  const row = await queryOne<AccrualPolicyRow>(
    `SELECT p.*, lt.name AS leave_type_name FROM leave_accrual_policies p JOIN leave_types lt ON lt.id = p.leave_type_id
     WHERE p.leave_type_id = ? AND p.effective_year <= ? AND p.is_active = 1
     ORDER BY p.effective_year DESC LIMIT 1`,
    [leaveTypeId, year],
    conn,
  );
  return row ? normalizePolicy(row) : null;
}

export async function listPolicyVersions(leaveTypeId: number): Promise<AccrualPolicyRow[]> {
  const rows = await query<AccrualPolicyRow>(
    `SELECT p.*, lt.name AS leave_type_name FROM leave_accrual_policies p JOIN leave_types lt ON lt.id = p.leave_type_id
     WHERE p.leave_type_id = ? ORDER BY p.effective_year DESC`,
    [leaveTypeId],
  );
  return rows.map(normalizePolicy);
}

/** Cac loai phep dang co chinh sach */
export async function policyLeaveTypeIds(conn: Queryable = getPool()): Promise<number[]> {
  const rows = await query<{ leave_type_id: number }>(
    'SELECT DISTINCT leave_type_id FROM leave_accrual_policies WHERE is_active = 1',
    [],
    conn,
  );
  return rows.map((r) => r.leave_type_id);
}

/** Luu chinh sach (tao moi hoac cap nhat phien ban cung nam hieu luc) */
export async function savePolicy(input: AccrualPolicyInput, userId: number | null): Promise<number> {
  const data: Record<string, unknown> = { ...input, is_active: 1, updated_by: userId };
  const cols = Object.keys(data);
  const updates = cols.filter((c) => c !== 'leave_type_id' && c !== 'effective_year').map((c) => `\`${c}\` = VALUES(\`${c}\`)`);
  await execute(
    `INSERT INTO leave_accrual_policies (${cols.map((c) => `\`${c}\``).join(', ')}, created_by)
     VALUES (${cols.map(() => '?').join(', ')}, ?)
     ON DUPLICATE KEY UPDATE ${updates.join(', ')}`,
    [...cols.map((c) => data[c] as never), userId],
  );
  const row = await queryOne<{ id: number }>(
    'SELECT id FROM leave_accrual_policies WHERE leave_type_id = ? AND effective_year = ?',
    [input.leave_type_id, input.effective_year],
  );
  return row?.id ?? 0;
}

/* ------------------------------------------------------------------ */
/* Nap du lieu nhan vien                                               */
/* ------------------------------------------------------------------ */

/** Ngay tinh mac dinh: nam qua khu -> 31/12; nam hien tai -> hom nay; nam tuong lai -> 01/01 */
export function defaultAsOf(year: number): string {
  const today = todayString();
  const current = Number(today.slice(0, 4));
  if (year < current) return `${year}-12-31`;
  if (year > current) return `${year}-01-01`;
  return today;
}

function inClause(ids: number[]): string {
  return ids.map(() => '?').join(',');
}

async function loadEmployees(year: number, employeeIds: number[] | undefined, conn: Queryable): Promise<PolicyEmployeeRow[]> {
  const params: (string | number)[] = [`${year}-12-31`, `${year}-01-01`];
  let extra = '';
  if (employeeIds) {
    if (employeeIds.length === 0) return [];
    extra = ` AND e.id IN (${inClause(employeeIds)})`;
    params.push(...employeeIds);
  }
  return query<PolicyEmployeeRow>(
    `SELECT e.id, e.employee_code, e.full_name, d.name AS department_name, e.status, e.hire_date, e.termination_date, e.probation_end_date
     FROM employees e LEFT JOIN departments d ON d.id = e.department_id
     WHERE e.deleted_at IS NULL AND e.hire_date <= ?
       AND (e.status NOT IN ('resigned','terminated') OR (e.termination_date IS NOT NULL AND e.termination_date >= ?))${extra}
     ORDER BY e.full_name`,
    params,
    conn,
  );
}

/** Chia so ngay nghi cua 1 don theo thang (ty le theo ngay lam viec trong khoang nghi) */
function distributeByMonth(
  start: string,
  end: string,
  startSession: string,
  endSession: string,
  total: number,
  weekdays: number[],
  into: Record<string, number>,
): void {
  const weights: Record<string, number> = {};
  let sum = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (countWorkdays(d, d, weekdays) === 0) continue;
    let w = 1;
    if (d === start && startSession !== 'full') w = 0.5;
    if (d === end && d !== start && endSession !== 'full') w = 0.5;
    const key = d.slice(0, 7);
    weights[key] = (weights[key] ?? 0) + w;
    sum += w;
  }
  if (sum <= 0) return;
  for (const [key, w] of Object.entries(weights)) into[key] = (into[key] ?? 0) + (total * w) / sum;
}

async function loadContexts(
  leaveTypeId: number,
  year: number,
  opts: { employeeIds?: number[] },
  conn: Queryable,
): Promise<EmployeeContext[]> {
  const employees = await loadEmployees(year, opts.employeeIds, conn);
  if (employees.length === 0) return [];
  const ids = employees.map((e) => e.id);
  const weekdays = await getWorkWeekdays(conn);

  const [adjustments, unpaid, balances, pending] = await Promise.all([
    query<{ employee_id: number; months: number }>(
      `SELECT employee_id, SUM(months) AS months FROM leave_service_adjustments WHERE employee_id IN (${inClause(ids)}) GROUP BY employee_id`,
      ids,
      conn,
    ),
    query<{ employee_id: number; start_date: string; end_date: string; start_session: string; end_session: string; total_days: number }>(
      `SELECT lr.employee_id, lr.start_date, lr.end_date, lr.start_session, lr.end_session, lr.total_days
       FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lt.code = ? AND lr.status = 'approved' AND lr.start_date <= ? AND lr.employee_id IN (${inClause(ids)})`,
      [UNPAID_LEAVE_CODE, `${year}-12-31`, ...ids],
      conn,
    ),
    query<PolicyBalanceRow>(
      `SELECT * FROM leave_balances WHERE leave_type_id = ? AND year = ? AND employee_id IN (${inClause(ids)})`,
      [leaveTypeId, year, ...ids],
      conn,
    ),
    query<{ employee_id: number; days: number }>(
      `SELECT employee_id, SUM(total_days) AS days FROM leave_requests
       WHERE leave_type_id = ? AND status = 'pending' AND YEAR(start_date) = ? AND employee_id IN (${inClause(ids)})
       GROUP BY employee_id`,
      [leaveTypeId, year, ...ids],
      conn,
    ),
  ]);

  // Ngay da dung truoc han phep chuyen sang (FIFO)
  const usedBefore = new Map<number, number>();
  const withExpiry = balances.filter((b) => b.carry_over_expires_on);
  for (const b of withExpiry) {
    const row = await queryOne<{ days: number | null }>(
      `SELECT SUM(total_days) AS days FROM leave_requests
       WHERE employee_id = ? AND leave_type_id = ? AND status = 'approved' AND start_date BETWEEN ? AND ?`,
      [b.employee_id, leaveTypeId, `${year}-01-01`, b.carry_over_expires_on as string],
      conn,
    );
    usedBefore.set(b.employee_id, Number(row?.days ?? 0));
  }

  const adjMap = new Map(adjustments.map((a) => [a.employee_id, Number(a.months)]));
  const pendingMap = new Map(pending.map((p) => [p.employee_id, Number(p.days)]));
  const balanceMap = new Map(balances.map((b) => [b.employee_id, b]));
  const unpaidMap = new Map<number, Record<string, number>>();
  for (const r of unpaid) {
    const bucket = unpaidMap.get(r.employee_id) ?? {};
    const end = minDate(r.end_date.slice(0, 10), `${year}-12-31`);
    distributeByMonth(r.start_date.slice(0, 10), end, r.start_session, r.end_session, Number(r.total_days), weekdays, bucket);
    unpaidMap.set(r.employee_id, bucket);
  }

  return employees.map((employee) => {
    const balance = balanceMap.get(employee.id) ?? null;
    return {
      employee,
      balance,
      input: {
        hire_date: employee.hire_date,
        end_date: employee.termination_date,
        probation_end: employee.probation_end_date,
        service_adjustment_months: adjMap.get(employee.id) ?? 0,
        unpaid_leave: unpaidMap.get(employee.id),
      },
      ledger: {
        carried_over_days: Number(balance?.carried_over_days ?? 0),
        carry_over_expired_days: Number(balance?.carry_over_expired_days ?? 0),
        carry_over_expires_on: balance?.carry_over_expires_on ?? null,
        carry_over_processed: !!balance?.carry_over_processed_at,
        adjustment_days: Number(balance?.adjustment_days ?? 0),
        used_days: Number(balance?.used_days ?? 0),
        used_before_expiry: usedBefore.get(employee.id),
        pending_days: pendingMap.get(employee.id) ?? 0,
      },
    };
  });
}

/* ------------------------------------------------------------------ */
/* Giai thich cho 1 nhan vien                                          */
/* ------------------------------------------------------------------ */

export interface EmployeeExplanation {
  employee: PolicyEmployeeRow;
  leaveType: Pick<LeaveType, 'id' | 'code' | 'name'>;
  policy: AccrualPolicyRow | null;
  /** true khi chua cau hinh chinh sach va dang dung mac dinh theo luat */
  usingLegalDefault: boolean;
  breakdown: EntitlementBreakdown;
  balance: PolicyBalanceRow | null;
  serviceAdjustments: ServiceAdjustmentRow[];
}

export async function explainEmployee(employeeId: number, leaveTypeId: number, year: number, asOf?: string): Promise<EmployeeExplanation> {
  const conn = getPool();
  const leaveType = await queryOne<Pick<LeaveType, 'id' | 'code' | 'name'>>('SELECT id, code, name FROM leave_types WHERE id = ?', [leaveTypeId]);
  if (!leaveType) throw new NotFoundError('Loại phép');
  const employee = await queryOne<PolicyEmployeeRow>(
    `SELECT e.id, e.employee_code, e.full_name, d.name AS department_name, e.status, e.hire_date, e.termination_date, e.probation_end_date
     FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ? AND e.deleted_at IS NULL`,
    [employeeId],
  );
  if (!employee) throw new NotFoundError('Nhân viên');
  const policy = await getEffectivePolicy(leaveTypeId, year);
  const [ctx] = await loadContexts(leaveTypeId, year, { employeeIds: [employeeId] }, conn);
  const weekdays = await getWorkWeekdays();
  const input: PolicyEmployee = ctx?.input ?? { hire_date: employee.hire_date, end_date: employee.termination_date, probation_end: employee.probation_end_date };
  const breakdown = computeEntitlement(
    policy ? toEnginePolicy(policy) : LEGAL_DEFAULT_POLICY,
    input,
    year,
    asOf ?? defaultAsOf(year),
    ctx?.ledger ?? {},
    { workWeekdays: weekdays },
  );
  return {
    employee,
    leaveType,
    policy,
    usingLegalDefault: !policy,
    breakdown,
    balance: ctx?.balance ?? null,
    serviceAdjustments: await listServiceAdjustments(employeeId),
  };
}

/* ------------------------------------------------------------------ */
/* Tinh lai quy phep                                                   */
/* ------------------------------------------------------------------ */

export interface ImpactRow {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  current_entitled: number;
  new_entitled: number;
  new_annual: number;
  delta: number;
  used_days: number;
  balance_after: number;
  negative: boolean;
  has_balance: boolean;
}

export interface ImpactSummary {
  year: number;
  asOf: string;
  employees: number;
  changed: number;
  totalBefore: number;
  totalAfter: number;
  totalDelta: number;
  negativeCount: number;
  rows: ImpactRow[];
}

async function computeImpact(policy: AccrualPolicy, leaveTypeId: number, year: number, asOf: string, conn: Queryable, employeeIds?: number[]): Promise<{ summary: ImpactSummary; contexts: EmployeeContext[]; results: EntitlementBreakdown[] }> {
  const contexts = await loadContexts(leaveTypeId, year, { employeeIds }, conn);
  const weekdays = await getWorkWeekdays(conn);
  const results = contexts.map((c) => computeEntitlement(policy, c.input, year, asOf, c.ledger, { workWeekdays: weekdays }));
  const rows: ImpactRow[] = contexts.map((c, i) => {
    const r = results[i];
    const current = Number(c.balance?.entitled_days ?? 0);
    return {
      employee_id: c.employee.id,
      employee_code: c.employee.employee_code,
      employee_name: c.employee.full_name,
      department_name: c.employee.department_name,
      current_entitled: current,
      new_entitled: r.accruedToDate,
      new_annual: r.annualEntitlement,
      delta: Math.round((r.accruedToDate - current) * 10) / 10,
      used_days: r.usedDays,
      balance_after: r.balance,
      negative: r.isNegative,
      has_balance: !!c.balance,
    };
  });
  const totalBefore = rows.reduce((s, r) => s + r.current_entitled, 0);
  const totalAfter = rows.reduce((s, r) => s + r.new_entitled, 0);
  return {
    contexts,
    results,
    summary: {
      year,
      asOf,
      employees: rows.length,
      changed: rows.filter((r) => r.delta !== 0 || !r.has_balance).length,
      totalBefore: Math.round(totalBefore * 10) / 10,
      totalAfter: Math.round(totalAfter * 10) / 10,
      totalDelta: Math.round((totalAfter - totalBefore) * 10) / 10,
      negativeCount: rows.filter((r) => r.negative).length,
      rows,
    },
  };
}

/** Xem truoc tac dong cua chinh sach (chua luu) len quy phep nam `year` */
export async function previewPolicyImpact(policy: AccrualPolicy, leaveTypeId: number, year: number): Promise<ImpactSummary> {
  const { summary } = await computeImpact(toEnginePolicy(policy), leaveTypeId, year, defaultAsOf(year), getPool());
  return summary;
}

function negativeFlag(r: EntitlementBreakdown, asOf: string): string | null {
  if (!r.isNegative) return null;
  const [y, m, d] = asOf.split('-');
  return `Số ngày đã dùng vượt số được hưởng ${formatDays(-r.balance)} ngày (tính lại ngày ${d}/${m}/${y})`;
}

export interface RecalculateResult {
  year: number;
  asOf: string;
  employees: number;
  inserted: number;
  increased: number;
  decreased: number;
  flagged: number;
  totalDelta: number;
}

/**
 * Tinh lai quy phep theo chinh sach dang hieu luc (idempotent).
 * Chi ghi entitled_days (phan da tich luy), annual_entitlement_days va canh bao;
 * KHONG thay doi used_days, adjustment_days, carried_over_days.
 */
export async function recalculateBalances(
  leaveTypeId: number,
  year: number,
  opts: { asOf?: string; employeeIds?: number[] } = {},
  conn: Queryable = getPool(),
): Promise<RecalculateResult> {
  const asOf = opts.asOf ?? defaultAsOf(year);
  const policy = await getEffectivePolicy(leaveTypeId, year, conn);
  const empty: RecalculateResult = { year, asOf, employees: 0, inserted: 0, increased: 0, decreased: 0, flagged: 0, totalDelta: 0 };
  if (!policy) return empty;
  const { summary, contexts, results } = await computeImpact(toEnginePolicy(policy), leaveTypeId, year, asOf, conn, opts.employeeIds);
  for (let i = 0; i < contexts.length; i++) {
    const c = contexts[i];
    const r = results[i];
    await execute(
      `INSERT INTO leave_balances (employee_id, leave_type_id, year, entitled_days, annual_entitlement_days, accrual_policy_id, accrual_calculated_at, balance_flag)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)
       ON DUPLICATE KEY UPDATE entitled_days = VALUES(entitled_days), annual_entitlement_days = VALUES(annual_entitlement_days),
         accrual_policy_id = VALUES(accrual_policy_id), accrual_calculated_at = VALUES(accrual_calculated_at), balance_flag = VALUES(balance_flag)`,
      [c.employee.id, leaveTypeId, year, r.accruedToDate, r.annualEntitlement, policy.id, negativeFlag(r, asOf)],
      conn,
    );
  }
  return {
    year,
    asOf,
    employees: summary.employees,
    inserted: summary.rows.filter((r) => !r.has_balance).length,
    increased: summary.rows.filter((r) => r.has_balance && r.delta > 0).length,
    decreased: summary.rows.filter((r) => r.has_balance && r.delta < 0).length,
    flagged: summary.negativeCount,
    totalDelta: summary.totalDelta,
  };
}

/* ------------------------------------------------------------------ */
/* Ket chuyen cuoi nam                                                 */
/* ------------------------------------------------------------------ */

export interface RolloverRow {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  annual_entitlement: number;
  carried_in: number;
  adjustment: number;
  used: number;
  remaining: number;
  carry: number;
  forfeited: number;
  expires_on: string | null;
  /** Phep chuyen sang dang ghi o nam sau (neu da ket chuyen truoc do) */
  existing_carry: number | null;
  /** Nam sau da xu ly het han -> khong ghi de */
  locked: boolean;
}

export interface RolloverPreview {
  fromYear: number;
  toYear: number;
  policy: AccrualPolicyRow | null;
  rows: RolloverRow[];
  totalCarry: number;
  totalForfeited: number;
}

export async function previewRollover(leaveTypeId: number, fromYear: number, conn: Queryable = getPool()): Promise<RolloverPreview> {
  const toYear = fromYear + 1;
  const [fromPolicy, toPolicy] = await Promise.all([getEffectivePolicy(leaveTypeId, fromYear, conn), getEffectivePolicy(leaveTypeId, toYear, conn)]);
  const policy = toPolicy ?? fromPolicy;
  if (!policy) return { fromYear, toYear, policy: null, rows: [], totalCarry: 0, totalForfeited: 0 };
  const asOf = `${fromYear}-12-31`;
  const contexts = (await loadContexts(leaveTypeId, fromYear, {}, conn)).filter((c) => !c.employee.termination_date || c.employee.termination_date > asOf);
  const ids = contexts.map((c) => c.employee.id);
  const targets = ids.length
    ? await query<PolicyBalanceRow>(
        `SELECT * FROM leave_balances WHERE leave_type_id = ? AND year = ? AND employee_id IN (${inClause(ids)})`,
        [leaveTypeId, toYear, ...ids],
        conn,
      )
    : [];
  const targetMap = new Map(targets.map((t) => [t.employee_id, t]));
  const weekdays = await getWorkWeekdays(conn);
  const enginePolicy = toEnginePolicy(fromPolicy ?? policy);
  const rows = contexts.map((c): RolloverRow => {
    const r = computeEntitlement(enginePolicy, c.input, fromYear, asOf, c.ledger, { workWeekdays: weekdays });
    const roll = computeRollover(toEnginePolicy(policy), r.balance, toYear);
    const target = targetMap.get(c.employee.id);
    return {
      employee_id: c.employee.id,
      employee_code: c.employee.employee_code,
      employee_name: c.employee.full_name,
      department_name: c.employee.department_name,
      annual_entitlement: r.annualEntitlement,
      carried_in: r.carryOver.usable,
      adjustment: r.adjustmentDays,
      used: r.usedDays,
      remaining: r.balance,
      carry: roll.carry,
      forfeited: roll.forfeited,
      expires_on: roll.expiresOn,
      existing_carry: target ? Number(target.carried_over_days) : null,
      locked: !!target?.carry_over_processed_at,
    };
  });
  return {
    fromYear,
    toYear,
    policy,
    rows,
    totalCarry: Math.round(rows.reduce((s, r) => s + r.carry, 0) * 10) / 10,
    totalForfeited: Math.round(rows.reduce((s, r) => s + r.forfeited, 0) * 10) / 10,
  };
}

export interface RolloverResultSummary {
  fromYear: number;
  toYear: number;
  employees: number;
  totalCarry: number;
  totalForfeited: number;
  skipped: number;
}

/**
 * Ket chuyen phep tu nam `fromYear` sang nam sau (idempotent: chay lai cho ket qua nhu nhau).
 * 1. Chot quy phep nam cu (tinh lai den 31/12) - khong doi so ngay da dung.
 * 2. Ghi phep chuyen sang + han su dung cho nam moi (bo qua ban ghi da xu ly het han).
 * 3. Tinh quy phep nam moi theo chinh sach.
 */
export async function rolloverYear(leaveTypeId: number, fromYear: number, conn?: Queryable): Promise<RolloverResultSummary> {
  const run = async (c: Queryable): Promise<RolloverResultSummary> => {
    const toYear = fromYear + 1;
    await recalculateBalances(leaveTypeId, fromYear, { asOf: `${fromYear}-12-31` }, c);
    const preview = await previewRollover(leaveTypeId, fromYear, c);
    let skipped = 0;
    for (const r of preview.rows) {
      if (r.locked) {
        skipped++;
        continue;
      }
      await execute(
        `INSERT INTO leave_balances (employee_id, leave_type_id, year, carried_over_days, carry_over_expires_on, carry_over_expired_days)
         VALUES (?, ?, ?, ?, ?, 0)
         ON DUPLICATE KEY UPDATE
           carried_over_days = IF(carry_over_processed_at IS NULL, VALUES(carried_over_days), carried_over_days),
           carry_over_expires_on = IF(carry_over_processed_at IS NULL, VALUES(carry_over_expires_on), carry_over_expires_on),
           carry_over_expired_days = IF(carry_over_processed_at IS NULL, 0, carry_over_expired_days)`,
        [r.employee_id, leaveTypeId, toYear, r.carry, r.expires_on],
        c,
      );
    }
    await recalculateBalances(leaveTypeId, toYear, {}, c);
    return { fromYear, toYear, employees: preview.rows.length, totalCarry: preview.totalCarry, totalForfeited: preview.totalForfeited, skipped };
  };
  return conn ? run(conn) : transaction((c) => run(c));
}

/* ------------------------------------------------------------------ */
/* Het han phep chuyen sang                                            */
/* ------------------------------------------------------------------ */

export interface ExpiryResult {
  asOf: string;
  balances: number;
  expiredDays: number;
  flagged: number;
}

/**
 * Huy phan phep chuyen sang chua dung khi qua han (idempotent nho carry_over_processed_at).
 * Phan bi huy = phep chuyen sang - so ngay da nghi truoc han (FIFO); chi giam carried_over_days, khong dong vao used_days.
 */
export async function processCarryOverExpiry(asOf: string = todayString()): Promise<ExpiryResult> {
  const due = await query<PolicyBalanceRow>(
    `SELECT * FROM leave_balances
     WHERE carry_over_expires_on IS NOT NULL AND carry_over_expires_on < ? AND carry_over_processed_at IS NULL`,
    [asOf],
  );
  let expiredDays = 0;
  let flagged = 0;
  for (const b of due) {
    await transaction(async (conn) => {
      const row = await queryOne<{ days: number | null }>(
        `SELECT SUM(total_days) AS days FROM leave_requests
         WHERE employee_id = ? AND leave_type_id = ? AND status = 'approved' AND start_date BETWEEN ? AND ?`,
        [b.employee_id, b.leave_type_id, `${b.year}-01-01`, b.carry_over_expires_on as string],
        conn,
      );
      const carried = Number(b.carried_over_days);
      const expiring = Math.round(computeCarryExpiry(carried, Number(row?.days ?? 0)) * 10) / 10;
      const remaining = Number(b.entitled_days) + (carried - expiring) + Number(b.adjustment_days) - Number(b.used_days);
      const flag = remaining < 0 ? `Số ngày đã dùng vượt số được hưởng ${formatDays(-remaining)} ngày sau khi hủy phép tồn hết hạn` : b.balance_flag;
      const res = await execute(
        `UPDATE leave_balances SET carried_over_days = carried_over_days - ?, carry_over_expired_days = ?, carry_over_processed_at = NOW(), balance_flag = ?
         WHERE id = ? AND carry_over_processed_at IS NULL`,
        [expiring, expiring, flag, b.id],
        conn,
      );
      if (res.affectedRows > 0) {
        expiredDays += expiring;
        if (remaining < 0) flagged++;
      }
    });
  }
  return { asOf, balances: due.length, expiredDays: Math.round(expiredDays * 10) / 10, flagged };
}

/** Danh sach phep chuyen sang sap / da het han trong nam (hien thi tren trang ket chuyen) */
export async function listCarryOverExpiries(leaveTypeId: number, year: number): Promise<(PolicyBalanceRow & { employee_code: string; employee_name: string })[]> {
  return query(
    `SELECT lb.*, e.employee_code, e.full_name AS employee_name FROM leave_balances lb JOIN employees e ON e.id = lb.employee_id
     WHERE lb.leave_type_id = ? AND lb.year = ? AND lb.carry_over_expires_on IS NOT NULL AND (lb.carried_over_days > 0 OR lb.carry_over_expired_days > 0)
     ORDER BY e.full_name`,
    [leaveTypeId, year],
  );
}

/* ------------------------------------------------------------------ */
/* Tac vu dinh ky                                                      */
/* ------------------------------------------------------------------ */

export interface MonthlyAccrualResult {
  asOf: string;
  types: number;
  employees: number;
  flagged: number;
}

/** Ngay 1 hang thang: tinh lai quy phep nam hien tai cua moi loai phep co chinh sach (idempotent) */
export async function runMonthlyAccrual(asOf: string = todayString()): Promise<MonthlyAccrualResult> {
  const year = Number(asOf.slice(0, 4));
  const types = await policyLeaveTypeIds();
  let employees = 0;
  let flagged = 0;
  for (const typeId of types) {
    const r = await recalculateBalances(typeId, year, { asOf });
    employees += r.employees;
    flagged += r.flagged;
  }
  return { asOf, types: types.length, employees, flagged };
}

/* ------------------------------------------------------------------ */
/* Tich hop voi quy phep / don nghi                                    */
/* ------------------------------------------------------------------ */

/**
 * Tao quy phep cho 1 nhan vien theo chinh sach (khi chua co ban ghi).
 * Phep chuyen sang lay tu so du nam truoc (gioi han theo chinh sach).
 */
export async function ensurePolicyBalance(employeeId: number, leaveTypeId: number, year: number, conn: Queryable = getPool()): Promise<boolean> {
  const policy = await getEffectivePolicy(leaveTypeId, year, conn);
  if (!policy) return false;
  const prev = await queryOne<{ remaining: number }>(
    `SELECT (entitled_days + carried_over_days + adjustment_days - used_days) AS remaining
     FROM leave_balances WHERE employee_id = ? AND leave_type_id = ? AND year = ?`,
    [employeeId, leaveTypeId, year - 1],
    conn,
  );
  const roll = computeRollover(toEnginePolicy(policy), Number(prev?.remaining ?? 0), year);
  await execute(
    `INSERT INTO leave_balances (employee_id, leave_type_id, year, carried_over_days, carry_over_expires_on)
     VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id`,
    [employeeId, leaveTypeId, year, roll.carry, roll.expiresOn],
    conn,
  );
  await recalculateBalances(leaveTypeId, year, { employeeIds: [employeeId] }, conn);
  return true;
}

export interface LeaveUsageRule {
  /** So ngay duoc phep vuot (so du am) */
  negativeLimit: number;
  /** Khong duoc dung phep den het ngay nay (thu viec) */
  lockedUntil: string | null;
}

/** Quy tac su dung phep theo chinh sach (dung khi tao don nghi) */
export async function getLeaveUsageRule(employeeId: number, leaveTypeId: number, year: number): Promise<LeaveUsageRule> {
  const policy = await getEffectivePolicy(leaveTypeId, year);
  if (!policy) return { negativeLimit: 0, lockedUntil: null };
  let lockedUntil: string | null = null;
  if (!policy.probation_usable) {
    const emp = await queryOne<{ probation_end_date: string | null }>('SELECT probation_end_date FROM employees WHERE id = ?', [employeeId]);
    lockedUntil = emp?.probation_end_date ?? null;
  }
  return { negativeLimit: policy.allow_negative ? Number(policy.max_negative_days) : 0, lockedUntil };
}

/* ------------------------------------------------------------------ */
/* Dieu chinh tham nien                                                */
/* ------------------------------------------------------------------ */

export async function listServiceAdjustments(employeeId: number): Promise<ServiceAdjustmentRow[]> {
  return query<ServiceAdjustmentRow>(
    `SELECT a.id, a.employee_id, a.months, a.reason, a.created_at, u.full_name AS created_by_name
     FROM leave_service_adjustments a LEFT JOIN users u ON u.id = a.created_by
     WHERE a.employee_id = ? ORDER BY a.created_at DESC`,
    [employeeId],
  );
}

export async function createServiceAdjustment(input: ServiceAdjustmentInput, userId: number | null): Promise<number> {
  return insertRow('leave_service_adjustments', { ...input, created_by: userId });
}

export async function deleteServiceAdjustment(id: number): Promise<ServiceAdjustmentRow> {
  const row = await queryOne<ServiceAdjustmentRow>('SELECT id, employee_id, months, reason, created_at, NULL AS created_by_name FROM leave_service_adjustments WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Điều chỉnh thâm niên');
  await execute('DELETE FROM leave_service_adjustments WHERE id = ?', [id]);
  return row;
}

