import 'server-only';
import { deleteRow, insertRow, query, queryOne, updateRow } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import type { EmployeeDependent, EmployeeDocument, EmployeeJobHistoryWithNames, SessionUser } from '@/types';
import type { DependentInput, DocumentInput, JobHistoryInput } from '@/validations/employee';
import { addJobHistory, getEmployee } from './employee.service';

/* ---------- Nguoi phu thuoc ---------- */

export async function listDependents(employeeId: number): Promise<EmployeeDependent[]> {
  return query<EmployeeDependent>('SELECT * FROM employee_dependents WHERE employee_id = ? ORDER BY date_of_birth', [employeeId]);
}

/** So nguoi phu thuoc dang duoc giam tru tai mot ngay */
export async function countTaxDependents(employeeId: number, onDate: string): Promise<number> {
  const rows = await query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM employee_dependents
     WHERE employee_id = ? AND is_tax_dependent = 1
       AND (deduction_from IS NULL OR deduction_from <= ?)
       AND (deduction_to IS NULL OR deduction_to >= ?)`,
    [employeeId, onDate, onDate],
  );
  return Number(rows[0]?.total ?? 0);
}

async function getDependent(employeeId: number, id: number): Promise<EmployeeDependent> {
  const row = await queryOne<EmployeeDependent>('SELECT * FROM employee_dependents WHERE id = ? AND employee_id = ?', [id, employeeId]);
  if (!row) throw new NotFoundError('Người phụ thuộc');
  return row;
}

export async function createDependent(employeeId: number, input: DependentInput): Promise<number> {
  await getEmployee(employeeId);
  return insertRow('employee_dependents', { ...input, employee_id: employeeId });
}

export async function updateDependent(employeeId: number, id: number, input: DependentInput): Promise<void> {
  await getDependent(employeeId, id);
  await updateRow('employee_dependents', id, { ...input });
}

export async function deleteDependent(employeeId: number, id: number): Promise<void> {
  await getDependent(employeeId, id);
  await deleteRow('employee_dependents', id);
}

/* ---------- Tai lieu ho so ---------- */

export async function listDocuments(employeeId: number): Promise<EmployeeDocument[]> {
  return query<EmployeeDocument>('SELECT * FROM employee_documents WHERE employee_id = ? ORDER BY created_at DESC', [employeeId]);
}

export async function createDocument(employeeId: number, input: DocumentInput, user: SessionUser): Promise<number> {
  await getEmployee(employeeId);
  return insertRow('employee_documents', { ...input, employee_id: employeeId, uploaded_by: user.id });
}

export async function deleteDocument(employeeId: number, id: number): Promise<void> {
  const row = await queryOne<EmployeeDocument>('SELECT * FROM employee_documents WHERE id = ? AND employee_id = ?', [id, employeeId]);
  if (!row) throw new NotFoundError('Tài liệu');
  await deleteRow('employee_documents', id);
}

/* ---------- Qua trinh cong tac ---------- */

export async function listJobHistories(employeeId: number): Promise<EmployeeJobHistoryWithNames[]> {
  return query<EmployeeJobHistoryWithNames>(
    `SELECT h.*, fd.name AS from_department_name, td.name AS to_department_name,
            fp.name AS from_position_name, tp.name AS to_position_name
     FROM employee_job_histories h
     LEFT JOIN departments fd ON fd.id = h.from_department_id
     LEFT JOIN departments td ON td.id = h.to_department_id
     LEFT JOIN positions fp ON fp.id = h.from_position_id
     LEFT JOIN positions tp ON tp.id = h.to_position_id
     WHERE h.employee_id = ?
     ORDER BY h.effective_date DESC, h.id DESC`,
    [employeeId],
  );
}

export async function createJobHistory(employeeId: number, input: JobHistoryInput, user: SessionUser): Promise<number> {
  await getEmployee(employeeId);
  return addJobHistory({ ...input, employee_id: employeeId, created_by: user.id });
}
