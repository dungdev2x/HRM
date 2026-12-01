import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { generateMonthlyCode } from '@/lib/codes';
import { deleteRow, execute, getPool, insertRow, paginate, queryOne, transaction, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { scopeCondition, type AccessScope } from '@/lib/scope';
import type { ContractStatus, ContractType, ContractWithEmployee, Employee, Paginated, SessionUser } from '@/types';
import type { ContractInput, TerminateContractInput } from '@/validations/contract';
import { addJobHistory } from './employee.service';

const SELECT_CONTRACT = `
  SELECT c.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
         s.full_name AS signer_name,
         CASE WHEN c.end_date IS NULL THEN NULL ELSE DATEDIFF(c.end_date, CURDATE()) END AS days_to_expire
  FROM contracts c
  JOIN employees e ON e.id = c.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN employees s ON s.id = c.signed_by`;

/** Bo loc hop dong */
export interface ContractFilter {
  search?: string;
  status?: ContractStatus;
  contract_type?: ContractType;
  employee_id?: number;
  /** Chi lay hop dong hieu luc se het han trong N ngay toi */
  expiring_days?: number;
}

export async function listContracts(
  filter: ContractFilter,
  page = 1,
  pageSize = 20,
  scope?: AccessScope,
): Promise<Paginated<ContractWithEmployee>> {
  const w = new WhereBuilder();
  w.like(['c.contract_no', 'e.full_name', 'e.employee_code'], filter.search);
  w.add('c.status = ?', filter.status);
  w.add('c.contract_type = ?', filter.contract_type);
  w.add('c.employee_id = ?', filter.employee_id);
  if (filter.expiring_days) {
    w.raw("c.status = 'active' AND c.end_date IS NOT NULL AND c.end_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)", filter.expiring_days);
  }
  if (scope) {
    const sc = scopeCondition(scope, 'c.employee_id');
    if (sc.clause) w.raw(sc.clause, ...sc.params);
  }
  const from = `FROM contracts c JOIN employees e ON e.id = c.employee_id`;
  return paginate<ContractWithEmployee>(
    `${SELECT_CONTRACT} ${w.sql()} ORDER BY c.start_date DESC, c.id DESC`,
    `SELECT COUNT(*) ${from} ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getContract(id: number, conn: Queryable = getPool()): Promise<ContractWithEmployee> {
  const row = await queryOne<ContractWithEmployee>(`${SELECT_CONTRACT} WHERE c.id = ?`, [id], conn);
  if (!row) throw new NotFoundError('Hợp đồng');
  return row;
}

/**
 * Khi hop dong co hieu luc: cac hop dong hieu luc khac cua nhan vien chuyen sang het han,
 * dong bo luong co ban / luong dong bao hiem vao ho so va ghi qua trinh dieu chinh luong.
 */
async function activateContract(contractId: number, input: ContractInput, user: SessionUser, conn: PoolConnection): Promise<void> {
  await execute(
    "UPDATE contracts SET status = 'expired' WHERE employee_id = ? AND status = 'active' AND id <> ?",
    [input.employee_id, contractId],
    conn,
  );
  const emp = await queryOne<Employee>('SELECT * FROM employees WHERE id = ?', [input.employee_id], conn);
  if (!emp) throw new NotFoundError('Nhân viên');
  const salaryChanged = Number(emp.base_salary) !== Number(input.base_salary);
  const insuranceChanged = (emp.insurance_salary ?? null) !== (input.insurance_salary ?? null);
  if (salaryChanged || insuranceChanged) {
    await execute('UPDATE employees SET base_salary = ?, insurance_salary = ? WHERE id = ?', [input.base_salary, input.insurance_salary, emp.id], conn);
  }
  if (input.contract_type !== 'probation' && emp.status === 'probation') {
    await execute("UPDATE employees SET status = 'active' WHERE id = ?", [emp.id], conn);
  }
  if (salaryChanged) {
    await addJobHistory(
      {
        employee_id: emp.id,
        change_type: 'salary_change',
        effective_date: input.start_date,
        decision_no: input.contract_no,
        old_salary: emp.base_salary,
        new_salary: input.base_salary,
        from_department_id: emp.department_id,
        to_department_id: emp.department_id,
        from_position_id: emp.position_id,
        to_position_id: emp.position_id,
        note: 'Cập nhật lương theo hợp đồng lao động',
        created_by: user.id,
      },
      conn,
    );
  }
}

export async function createContract(input: ContractInput, user: SessionUser): Promise<number> {
  return transaction(async (conn) => {
    const contractNo = input.contract_no ?? (await generateMonthlyCode('HD', 'contracts', 'contract_no', conn));
    const data: ContractInput = { ...input, contract_no: contractNo };
    const id = await insertRow('contracts', { ...data }, conn);
    if (data.status === 'active') await activateContract(id, data, user, conn);
    return id;
  });
}

export async function updateContract(id: number, input: ContractInput, user: SessionUser): Promise<void> {
  await transaction(async (conn) => {
    const before = await getContract(id, conn);
    if (before.status === 'terminated') throw new ConflictError('Hợp đồng đã chấm dứt, không thể sửa');
    const data: ContractInput = { ...input, contract_no: input.contract_no ?? before.contract_no };
    await updateRow('contracts', id, { ...data }, conn);
    if (data.status === 'active') await activateContract(id, data, user, conn);
  });
}

export async function deleteContract(id: number): Promise<void> {
  const c = await getContract(id);
  if (c.status !== 'draft') throw new ConflictError('Chỉ được xóa hợp đồng ở trạng thái nháp');
  await deleteRow('contracts', id);
}

export async function terminateContract(id: number, input: TerminateContractInput): Promise<void> {
  const c = await getContract(id);
  if (c.status !== 'active') throw new ConflictError('Chỉ chấm dứt được hợp đồng đang hiệu lực');
  await updateRow('contracts', id, {
    status: 'terminated',
    terminated_date: input.terminated_date,
    termination_reason: input.termination_reason,
  });
}

/** Chuyen cac hop dong da qua ngay ket thuc sang 'expired'. Tra ve so hop dong duoc cap nhat. */
export async function refreshExpiredContracts(): Promise<number> {
  const res = await execute("UPDATE contracts SET status = 'expired' WHERE status = 'active' AND end_date IS NOT NULL AND end_date < CURDATE()");
  return res.affectedRows;
}
