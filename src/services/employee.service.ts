import 'server-only';
import { generateSequentialCode } from '@/lib/codes';
import { execute, insertRow, paginate, query, queryOne, transaction, updateRow, WhereBuilder, type Queryable, getPool } from '@/lib/db';
import { AppError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { getAccessScope, inScope, scopeCondition, type AccessScope } from '@/lib/scope';
import type { Employee, EmployeeStatus, EmployeeWithRelations, EmploymentType, JobChangeType, Paginated, SessionUser } from '@/types';
import type { EmployeeInput } from '@/validations/employee';
import { startOnboardingSafe } from './onboarding.service';

const SELECT_EMPLOYEE = `
  SELECT e.*, d.name AS department_name, p.name AS position_name, m.full_name AS manager_name
  FROM employees e
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN positions p ON p.id = e.position_id
  LEFT JOIN employees m ON m.id = e.manager_id`;

/** Bo loc danh sach nhan vien */
export interface EmployeeFilter {
  search?: string;
  department_id?: number;
  position_id?: number;
  status?: EmployeeStatus;
  employment_type?: EmploymentType;
  /** Mac dinh an nhan vien da nghi; true = hien tat ca */
  include_inactive?: boolean;
}

function buildWhere(filter: EmployeeFilter, scope?: AccessScope): WhereBuilder {
  const w = new WhereBuilder();
  w.raw('e.deleted_at IS NULL');
  w.like(['e.employee_code', 'e.full_name', 'e.email', 'e.phone', 'e.national_id'], filter.search);
  w.add('e.department_id = ?', filter.department_id);
  w.add('e.position_id = ?', filter.position_id);
  w.add('e.employment_type = ?', filter.employment_type);
  if (filter.status) w.add('e.status = ?', filter.status);
  else if (!filter.include_inactive) w.raw("e.status NOT IN ('resigned','terminated')");
  if (scope) {
    const sc = scopeCondition(scope, 'e.id');
    if (sc.clause) w.raw(sc.clause, ...sc.params);
  }
  return w;
}

export async function listEmployees(
  filter: EmployeeFilter,
  page = 1,
  pageSize = 20,
  scope?: AccessScope,
): Promise<Paginated<EmployeeWithRelations>> {
  const w = buildWhere(filter, scope);
  return paginate<EmployeeWithRelations>(
    `${SELECT_EMPLOYEE} ${w.sql()} ORDER BY e.employee_code`,
    `SELECT COUNT(*) FROM employees e ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

/** Lay toan bo (khong phan trang) de xuat file */
export async function listEmployeesForExport(filter: EmployeeFilter, scope?: AccessScope): Promise<EmployeeWithRelations[]> {
  const w = buildWhere(filter, scope);
  return query<EmployeeWithRelations>(`${SELECT_EMPLOYEE} ${w.sql()} ORDER BY e.employee_code`, w.params);
}

export async function getEmployee(id: number, conn: Queryable = getPool()): Promise<EmployeeWithRelations> {
  const row = await queryOne<EmployeeWithRelations>(`${SELECT_EMPLOYEE} WHERE e.id = ? AND e.deleted_at IS NULL`, [id], conn);
  if (!row) throw new NotFoundError('Nhân viên');
  return row;
}

/** Dau vao ghi 1 dong qua trinh cong tac */
export interface JobHistoryRecord {
  employee_id: number;
  change_type: JobChangeType;
  effective_date: string;
  decision_no?: string | null;
  from_department_id?: number | null;
  to_department_id?: number | null;
  from_position_id?: number | null;
  to_position_id?: number | null;
  old_salary?: number | null;
  new_salary?: number | null;
  note?: string | null;
  created_by?: number | null;
}

export async function addJobHistory(record: JobHistoryRecord, conn: Queryable = getPool()): Promise<number> {
  return insertRow('employee_job_histories', { ...record }, conn);
}

async function assertValidManager(employeeId: number | null, managerId: number | null): Promise<void> {
  if (managerId && employeeId && managerId === employeeId) {
    throw new AppError('Nhân viên không thể là quản lý của chính mình', 422, { manager_id: ['Không được chọn chính nhân viên này'] });
  }
}

export async function createEmployee(input: EmployeeInput, user: SessionUser): Promise<number> {
  const id = await transaction(async (conn) => {
    const code = input.employee_code ?? (await generateSequentialCode('NV', 'employees', 'employee_code', 4, conn));
    const id = await insertRow('employees', { ...input, employee_code: code }, conn);
    await addJobHistory(
      {
        employee_id: id,
        change_type: 'hire',
        effective_date: input.hire_date,
        to_department_id: input.department_id,
        to_position_id: input.position_id,
        new_salary: input.base_salary,
        note: 'Tiếp nhận nhân viên mới',
        created_by: user.id,
      },
      conn,
    );
    return id;
  });
  // Hook: tu tao checklist tiep nhan (khong nem loi, khong anh huong viec tao nhan vien)
  await startOnboardingSafe(id, input.hire_date, user.id);
  return id;
}

/** Xac dinh loai thay doi cong tac dua tren truoc/sau */
async function detectChangeType(before: Employee, after: EmployeeInput, conn: Queryable): Promise<JobChangeType | null> {
  const deptChanged = before.department_id !== after.department_id;
  const posChanged = before.position_id !== after.position_id;
  const salaryChanged = Number(before.base_salary) !== Number(after.base_salary);
  if (!deptChanged && !posChanged && !salaryChanged) return null;
  if (posChanged) {
    const levels = await query<{ id: number; level: number }>(
      'SELECT id, level FROM positions WHERE id IN (?, ?)',
      [before.position_id ?? -1, after.position_id ?? -1],
      conn,
    );
    const oldLevel = levels.find((l) => l.id === before.position_id)?.level ?? 0;
    const newLevel = levels.find((l) => l.id === after.position_id)?.level ?? 0;
    if (newLevel > oldLevel) return 'promotion';
    if (newLevel < oldLevel) return 'demotion';
  }
  if (deptChanged || posChanged) return 'transfer';
  return 'salary_change';
}

export async function updateEmployee(id: number, input: EmployeeInput, user: SessionUser): Promise<void> {
  await assertValidManager(id, input.manager_id);
  await transaction(async (conn) => {
    const before = await getEmployee(id, conn);
    const changeType = await detectChangeType(before, input, conn);
    await updateRow('employees', id, { ...input, employee_code: input.employee_code ?? before.employee_code }, conn);
    if (changeType) {
      await addJobHistory(
        {
          employee_id: id,
          change_type: changeType,
          effective_date: todayString(),
          from_department_id: before.department_id,
          to_department_id: input.department_id,
          from_position_id: before.position_id,
          to_position_id: input.position_id,
          old_salary: before.base_salary,
          new_salary: input.base_salary,
          note: 'Tự động ghi nhận khi cập nhật hồ sơ',
          created_by: user.id,
        },
        conn,
      );
    }
  });
}

/** Xoa mem: dat deleted_at, khoa tai khoan lien ket */
export async function deleteEmployee(id: number): Promise<void> {
  await getEmployee(id);
  await transaction(async (conn) => {
    await execute('UPDATE employees SET deleted_at = NOW() WHERE id = ?', [id], conn);
    await execute('UPDATE users SET is_active = 0 WHERE employee_id = ?', [id], conn);
    await execute('UPDATE departments SET manager_id = NULL WHERE manager_id = ?', [id], conn);
  });
}

/** Cac cot xuat CSV */
const EXPORT_COLUMNS: { header: string; value: (e: EmployeeWithRelations) => string | number | null }[] = [
  { header: 'Mã NV', value: (e) => e.employee_code },
  { header: 'Họ tên', value: (e) => e.full_name },
  { header: 'Giới tính', value: (e) => ({ male: 'Nam', female: 'Nữ', other: 'Khác' })[e.gender] },
  { header: 'Ngày sinh', value: (e) => e.date_of_birth },
  { header: 'CCCD', value: (e) => e.national_id },
  { header: 'MST', value: (e) => e.tax_code },
  { header: 'Số BHXH', value: (e) => e.social_insurance_no },
  { header: 'Email', value: (e) => e.email },
  { header: 'Điện thoại', value: (e) => e.phone },
  { header: 'Phòng ban', value: (e) => e.department_name },
  { header: 'Chức vụ', value: (e) => e.position_name },
  { header: 'Quản lý', value: (e) => e.manager_name },
  { header: 'Ngày vào làm', value: (e) => e.hire_date },
  { header: 'Trạng thái', value: (e) => e.status },
  { header: 'Lương cơ bản', value: (e) => e.base_salary },
  { header: 'Ngân hàng', value: (e) => e.bank_name },
  { header: 'Số tài khoản', value: (e) => e.bank_account_no },
];

function csvCell(value: string | number | null): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Tao noi dung CSV (UTF-8 co BOM de Excel doc dung tieng Viet) */
export function employeesToCsv(rows: EmployeeWithRelations[]): string {
  const lines = [EXPORT_COLUMNS.map((c) => csvCell(c.header)).join(',')];
  for (const r of rows) lines.push(EXPORT_COLUMNS.map((c) => csvCell(c.value(r))).join(','));
  return `﻿${lines.join('\r\n')}`;
}

/**
 * Pham vi xem ho so nhan vien (theo phan quyen module 'employees'):
 * - manage / view_all: toan bo
 * - approve: ban than + cap duoi
 * - con lai: chi ban than
 */
export async function getEmployeeScope(user: SessionUser): Promise<AccessScope> {
  return getAccessScope(user, 'employees');
}

/** Lay nhan vien va dam bao nguoi dung duoc phep xem */
export async function getEmployeeForUser(id: number, user: SessionUser): Promise<EmployeeWithRelations> {
  const scope = await getEmployeeScope(user);
  if (!inScope(scope, id)) throw new NotFoundError('Nhân viên');
  return getEmployee(id);
}
