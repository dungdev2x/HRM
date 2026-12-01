import 'server-only';
import { deleteRow, insertRow, query, queryOne, queryScalar, updateRow, WhereBuilder } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import type { LeaveType, SelectOption } from '@/types';
import type { LeaveTypeInput } from '@/validations/leave';

/** Ma loai phep nam: ap dung tinh theo tham nien va ty le thoi gian lam viec */
export const ANNUAL_LEAVE_CODE = 'AL';

export async function listLeaveTypes(filter: { search?: string; is_active?: string } = {}): Promise<LeaveType[]> {
  const w = new WhereBuilder();
  w.like(['code', 'name'], filter.search);
  if (filter.is_active === '1' || filter.is_active === '0') w.raw('is_active = ?', Number(filter.is_active));
  return query<LeaveType>(`SELECT * FROM leave_types ${w.sql()} ORDER BY id`, w.params);
}

export async function leaveTypeOptions(): Promise<SelectOption[]> {
  const rows = await listLeaveTypes({ is_active: '1' });
  return rows.map((r) => ({ value: r.id, label: `${r.name}${r.is_paid ? '' : ' (không lương)'}` }));
}

export async function getLeaveType(id: number): Promise<LeaveType> {
  const row = await queryOne<LeaveType>('SELECT * FROM leave_types WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Loại nghỉ phép');
  return row;
}

export async function createLeaveType(input: LeaveTypeInput): Promise<number> {
  return insertRow('leave_types', { ...input });
}

export async function updateLeaveType(id: number, input: LeaveTypeInput): Promise<void> {
  await getLeaveType(id);
  await updateRow('leave_types', id, { ...input });
}

export async function deleteLeaveType(id: number): Promise<void> {
  await getLeaveType(id);
  const used = Number((await queryScalar<number>('SELECT COUNT(*) FROM leave_requests WHERE leave_type_id = ?', [id])) ?? 0);
  if (used > 0) throw new ConflictError('Loại phép đã có đơn nghỉ, hãy chuyển sang ngừng sử dụng thay vì xóa');
  await deleteRow('leave_types', id);
}
