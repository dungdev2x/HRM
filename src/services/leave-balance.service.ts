import 'server-only';
import { execute, getPool, paginate, query, queryOne, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import { scopeCondition, type AccessScope } from '@/lib/scope';
import type { LeaveBalance, LeaveBalanceWithNames, LeaveType, Paginated } from '@/types';
import type { LeaveBalanceInput, LeaveBalanceUpdateInput } from '@/validations/leave';
import { ensurePolicyBalance, policyLeaveTypeIds, rolloverYear } from './leave-policy.service';
import { ANNUAL_LEAVE_CODE } from './leave-type.service';

const SELECT_BALANCE = `
  SELECT lb.*, e.employee_code, e.full_name AS employee_name, lt.name AS leave_type_name,
    (lb.entitled_days + lb.carried_over_days + lb.adjustment_days - lb.used_days) AS remaining_days
  FROM leave_balances lb
  JOIN employees e ON e.id = lb.employee_id
  JOIN leave_types lt ON lt.id = lb.leave_type_id`;

export interface LeaveBalanceFilter {
  year: number;
  search?: string;
  leave_type_id?: string;
  department_id?: string;
  page: number;
  pageSize: number;
}

export async function listLeaveBalances(scope: AccessScope, filter: LeaveBalanceFilter): Promise<Paginated<LeaveBalanceWithNames>> {
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'lb.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.raw('lb.year = ?', filter.year);
  w.add('lb.leave_type_id = ?', filter.leave_type_id ? Number(filter.leave_type_id) : undefined);
  w.add('e.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return paginate<LeaveBalanceWithNames>(
    `${SELECT_BALANCE} ${w.sql()} ORDER BY e.full_name, lt.id`,
    `SELECT COUNT(*) FROM leave_balances lb JOIN employees e ON e.id = lb.employee_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getLeaveBalance(id: number): Promise<LeaveBalanceWithNames> {
  const row = await queryOne<LeaveBalanceWithNames>(`${SELECT_BALANCE} WHERE lb.id = ?`, [id]);
  if (!row) throw new NotFoundError('Quỹ phép');
  return row;
}

/** Quy phep cua 1 nhan vien trong nam (dung cho trang ca nhan / form xin nghi) */
export async function getEmployeeBalances(employeeId: number, year: number): Promise<LeaveBalanceWithNames[]> {
  return query<LeaveBalanceWithNames>(`${SELECT_BALANCE} WHERE lb.employee_id = ? AND lb.year = ? ORDER BY lt.id`, [employeeId, year]);
}

function roundHalf(v: number): number {
  return Math.round(v * 2) / 2;
}

/**
 * Tinh so ngay phep duoc huong trong nam.
 * - Phep nam (ma AL): ty le theo so thang lam viec neu vao lam trong nam; +1 ngay moi 5 nam tham nien (Dieu 113, 114 BLLD 2019).
 * - Loai khac: bang days_per_year.
 */
export function computeEntitlement(type: LeaveType, hireDate: string, year: number): number {
  const base = Number(type.days_per_year);
  if (type.code !== ANNUAL_LEAVE_CODE) return base;
  const hireYear = Number(hireDate.slice(0, 4));
  const hireMonth = Number(hireDate.slice(5, 7));
  if (hireYear > year) return 0;
  if (hireYear === year) return roundHalf((base * (12 - hireMonth + 1)) / 12);
  // Tham nien tinh den ngay 01/01 cua nam
  const hireDay = Number(hireDate.slice(8, 10));
  let years = year - hireYear;
  if (hireMonth > 1 || hireDay > 1) years -= 1;
  return base + Math.floor(Math.max(0, years) / 5);
}

interface BalanceEmployee {
  id: number;
  hire_date: string;
}

async function carryOverFor(employeeId: number, type: LeaveType, year: number, conn: Queryable): Promise<number> {
  if (!type.allow_carry_over) return 0;
  const prev = await queryOne<{ remaining: number }>(
    `SELECT (entitled_days + carried_over_days + adjustment_days - used_days) AS remaining
     FROM leave_balances WHERE employee_id = ? AND leave_type_id = ? AND year = ?`,
    [employeeId, type.id, year - 1],
    conn,
  );
  const remaining = Math.max(0, Number(prev?.remaining ?? 0));
  return Math.min(remaining, Number(type.max_carry_over_days));
}

/**
 * Dam bao ton tai ban ghi quy phep (tao moi voi so ngay duoc huong neu chua co).
 */
export async function ensureBalance(
  employeeId: number,
  leaveTypeId: number,
  year: number,
  conn: Queryable = getPool(),
): Promise<LeaveBalance> {
  const existing = await queryOne<LeaveBalance>(
    'SELECT * FROM leave_balances WHERE employee_id = ? AND leave_type_id = ? AND year = ?',
    [employeeId, leaveTypeId, year],
    conn,
  );
  if (existing) return existing;
  // Loai phep co chinh sach (vd phep nam theo luat): tinh theo bo may chinh sach
  if (await ensurePolicyBalance(employeeId, leaveTypeId, year, conn)) {
    const created = await queryOne<LeaveBalance>(
      'SELECT * FROM leave_balances WHERE employee_id = ? AND leave_type_id = ? AND year = ?',
      [employeeId, leaveTypeId, year],
      conn,
    );
    if (created) return created;
  }
  const type = await queryOne<LeaveType>('SELECT * FROM leave_types WHERE id = ?', [leaveTypeId], conn);
  const emp = await queryOne<BalanceEmployee>('SELECT id, hire_date FROM employees WHERE id = ?', [employeeId], conn);
  if (!type || !emp) throw new NotFoundError('Nhân viên hoặc loại phép');
  const entitled = computeEntitlement(type, emp.hire_date, year);
  const carried = await carryOverFor(employeeId, type, year, conn);
  await execute(
    `INSERT INTO leave_balances (employee_id, leave_type_id, year, entitled_days, carried_over_days)
     VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id`,
    [employeeId, leaveTypeId, year, entitled, carried],
    conn,
  );
  return (await queryOne<LeaveBalance>(
    'SELECT * FROM leave_balances WHERE employee_id = ? AND leave_type_id = ? AND year = ?',
    [employeeId, leaveTypeId, year],
    conn,
  )) as LeaveBalance;
}

/** Tang/giam so ngay da dung */
export async function adjustUsedDays(
  employeeId: number,
  leaveTypeId: number,
  year: number,
  delta: number,
  conn: Queryable = getPool(),
): Promise<void> {
  const balance = await ensureBalance(employeeId, leaveTypeId, year, conn);
  await execute('UPDATE leave_balances SET used_days = GREATEST(0, used_days + ?) WHERE id = ?', [delta, balance.id], conn);
}

export interface InitializeBalancesResult {
  employees: number;
  balances: number;
}

/**
 * Khoi tao quy phep nam cho toan bo nhan vien dang lam viec.
 * Cap nhat entitled/carried_over neu da ton tai; giu nguyen used_days va adjustment_days.
 */
export async function initializeYearBalances(year: number): Promise<InitializeBalancesResult> {
  const conn = getPool();
  const employees = await query<BalanceEmployee>(
    `SELECT id, hire_date FROM employees
     WHERE deleted_at IS NULL AND status NOT IN ('resigned','terminated') AND YEAR(hire_date) <= ?`,
    [year],
  );
  const allTypes = await query<LeaveType>('SELECT * FROM leave_types WHERE is_active = 1 AND days_per_year > 0');
  // Loai phep co chinh sach: ket chuyen tu nam truoc + tinh theo chinh sach (idempotent)
  const policyTypeIds = new Set(await policyLeaveTypeIds());
  const types = allTypes.filter((t) => !policyTypeIds.has(t.id));
  let count = 0;
  for (const type of allTypes.filter((t) => policyTypeIds.has(t.id))) {
    await rolloverYear(type.id, year - 1);
    count += employees.length;
  }
  for (const emp of employees) {
    for (const type of types) {
      const entitled = computeEntitlement(type, emp.hire_date, year);
      const carried = await carryOverFor(emp.id, type, year, conn);
      await execute(
        `INSERT INTO leave_balances (employee_id, leave_type_id, year, entitled_days, carried_over_days)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE entitled_days = VALUES(entitled_days), carried_over_days = VALUES(carried_over_days)`,
        [emp.id, type.id, year, entitled, carried],
      );
      count++;
    }
  }
  return { employees: employees.length, balances: count };
}

/** HR tao/ghi de quy phep thu cong */
export async function upsertLeaveBalance(input: LeaveBalanceInput): Promise<number> {
  await execute(
    `INSERT INTO leave_balances (employee_id, leave_type_id, year, entitled_days, carried_over_days, adjustment_days)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE entitled_days = VALUES(entitled_days), carried_over_days = VALUES(carried_over_days),
       adjustment_days = VALUES(adjustment_days)`,
    [input.employee_id, input.leave_type_id, input.year, input.entitled_days, input.carried_over_days, input.adjustment_days],
  );
  const row = await queryOne<{ id: number }>(
    'SELECT id FROM leave_balances WHERE employee_id = ? AND leave_type_id = ? AND year = ?',
    [input.employee_id, input.leave_type_id, input.year],
  );
  return row?.id ?? 0;
}

export async function updateLeaveBalance(id: number, input: LeaveBalanceUpdateInput): Promise<void> {
  await getLeaveBalance(id);
  await updateRow('leave_balances', id, { ...input });
}
