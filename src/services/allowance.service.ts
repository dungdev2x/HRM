import 'server-only';
import { deleteRow, insertRow, paginate, query, queryOne, queryScalar, updateRow, WhereBuilder } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import type { Paginated } from '@/types';
import type { AllowanceType, EmployeeAllowanceWithNames } from '@/types/payroll';
import type { AllowanceTypeInput, EmployeeAllowanceInput } from '@/validations/payroll';

// ---------------- Loai phu cap ----------------

export async function listAllowanceTypes(activeOnly = false): Promise<AllowanceType[]> {
  return query<AllowanceType>(`SELECT * FROM allowance_types ${activeOnly ? 'WHERE is_active = 1' : ''} ORDER BY name`);
}

export async function getAllowanceType(id: number): Promise<AllowanceType> {
  const row = await queryOne<AllowanceType>('SELECT * FROM allowance_types WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Loại phụ cấp');
  return row;
}

export async function createAllowanceType(input: AllowanceTypeInput): Promise<number> {
  return insertRow('allowance_types', { ...input });
}

export async function updateAllowanceType(id: number, input: AllowanceTypeInput): Promise<void> {
  await getAllowanceType(id);
  await updateRow('allowance_types', id, { ...input });
}

export async function deleteAllowanceType(id: number): Promise<void> {
  await getAllowanceType(id);
  const used = Number((await queryScalar<number>('SELECT COUNT(*) FROM employee_allowances WHERE allowance_type_id = ?', [id])) ?? 0);
  if (used > 0) throw new ConflictError(`Loại phụ cấp đang được gán cho ${used} nhân viên, hãy ngừng sử dụng thay vì xóa`);
  await deleteRow('allowance_types', id);
}

// ---------------- Phu cap nhan vien ----------------

const SELECT_EMPLOYEE_ALLOWANCE = `
  SELECT ea.*, e.employee_code, e.full_name AS employee_name, t.name AS allowance_name, t.code AS allowance_code,
    t.is_taxable, t.is_insurable
  FROM employee_allowances ea
  JOIN employees e ON e.id = ea.employee_id
  JOIN allowance_types t ON t.id = ea.allowance_type_id`;

const COUNT_EMPLOYEE_ALLOWANCE = `
  SELECT COUNT(*) FROM employee_allowances ea
  JOIN employees e ON e.id = ea.employee_id
  JOIN allowance_types t ON t.id = ea.allowance_type_id`;

export interface EmployeeAllowanceFilter {
  search?: string;
  allowance_type_id?: number;
  employee_id?: number;
  /** '1' = chi phu cap dang hieu luc */
  active?: string;
  page: number;
  pageSize: number;
}

export async function listEmployeeAllowances(filter: EmployeeAllowanceFilter): Promise<Paginated<EmployeeAllowanceWithNames>> {
  const w = new WhereBuilder();
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  w.add('ea.allowance_type_id = ?', filter.allowance_type_id);
  w.add('ea.employee_id = ?', filter.employee_id);
  if (filter.active === '1') w.raw('ea.effective_from <= CURDATE() AND (ea.effective_to IS NULL OR ea.effective_to >= CURDATE())');
  return paginate<EmployeeAllowanceWithNames>(
    `${SELECT_EMPLOYEE_ALLOWANCE} ${w.sql()} ORDER BY e.full_name, t.name`,
    `${COUNT_EMPLOYEE_ALLOWANCE} ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getEmployeeAllowance(id: number): Promise<EmployeeAllowanceWithNames> {
  const row = await queryOne<EmployeeAllowanceWithNames>(`${SELECT_EMPLOYEE_ALLOWANCE} WHERE ea.id = ?`, [id]);
  if (!row) throw new NotFoundError('Phụ cấp nhân viên');
  return row;
}

export async function createEmployeeAllowance(input: EmployeeAllowanceInput): Promise<number> {
  return insertRow('employee_allowances', { ...input });
}

export async function updateEmployeeAllowance(id: number, input: EmployeeAllowanceInput): Promise<void> {
  await getEmployeeAllowance(id);
  await updateRow('employee_allowances', id, { ...input });
}

export async function deleteEmployeeAllowance(id: number): Promise<void> {
  await getEmployeeAllowance(id);
  await deleteRow('employee_allowances', id);
}

export async function allowanceTypeOptions(): Promise<{ value: number; label: string }[]> {
  const rows = await listAllowanceTypes(true);
  return rows.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }));
}
