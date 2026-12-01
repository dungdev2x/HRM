import 'server-only';
import { deleteRow, execute, getPool, insertRow, paginate, query, queryOne, queryScalar, transaction, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { isoWeekday, parseDate } from '@/lib/workdays';
import type { Paginated, SelectOption, ShiftAssignmentWithNames, WorkShift } from '@/types';
import type { ShiftAssignmentInput, WorkShiftInput } from '@/validations/attendance';

/* ------------------------------ Ca lam viec ------------------------------ */

export async function listShifts(filter: { search?: string; is_active?: string } = {}): Promise<WorkShift[]> {
  const w = new WhereBuilder();
  w.like(['code', 'name'], filter.search);
  if (filter.is_active === '1' || filter.is_active === '0') w.raw('is_active = ?', Number(filter.is_active));
  return query<WorkShift>(`SELECT * FROM work_shifts ${w.sql()} ORDER BY is_default DESC, start_time`, w.params);
}

export async function shiftOptions(): Promise<SelectOption[]> {
  const rows = await listShifts({ is_active: '1' });
  return rows.map((s) => ({ value: s.id, label: `${s.name} (${s.start_time.slice(0, 5)} - ${s.end_time.slice(0, 5)})` }));
}

export async function getShift(id: number, conn: Queryable = getPool()): Promise<WorkShift> {
  const row = await queryOne<WorkShift>('SELECT * FROM work_shifts WHERE id = ?', [id], conn);
  if (!row) throw new NotFoundError('Ca làm việc');
  return row;
}

export async function getDefaultShift(conn: Queryable = getPool()): Promise<WorkShift | null> {
  return queryOne<WorkShift>(
    'SELECT * FROM work_shifts WHERE is_active = 1 ORDER BY is_default DESC, id ASC LIMIT 1',
    [],
    conn,
  );
}

export async function createShift(input: WorkShiftInput): Promise<number> {
  return transaction(async (conn) => {
    if (input.is_default) await execute('UPDATE work_shifts SET is_default = 0', [], conn);
    return insertRow('work_shifts', { ...input }, conn);
  });
}

export async function updateShift(id: number, input: WorkShiftInput): Promise<void> {
  await getShift(id);
  await transaction(async (conn) => {
    if (input.is_default) await execute('UPDATE work_shifts SET is_default = 0 WHERE id <> ?', [id], conn);
    await updateRow('work_shifts', id, { ...input }, conn);
  });
}

export async function deleteShift(id: number): Promise<void> {
  await getShift(id);
  const used = Number((await queryScalar<number>('SELECT COUNT(*) FROM attendance_records WHERE shift_id = ?', [id])) ?? 0);
  if (used > 0) throw new ConflictError('Ca làm việc đã có dữ liệu chấm công, hãy chuyển sang "Ngừng sử dụng" thay vì xóa');
  await deleteRow('work_shifts', id);
}

/* ------------------------------- Phan ca -------------------------------- */

const SELECT_ASSIGNMENT = `
  SELECT sa.*, e.full_name AS employee_name, e.employee_code, s.name AS shift_name, s.code AS shift_code
  FROM shift_assignments sa
  JOIN employees e ON e.id = sa.employee_id
  JOIN work_shifts s ON s.id = sa.shift_id`;

export interface ShiftAssignmentFilter {
  search?: string;
  shift_id?: string;
  department_id?: string;
  page: number;
  pageSize: number;
}

export async function listShiftAssignments(filter: ShiftAssignmentFilter): Promise<Paginated<ShiftAssignmentWithNames>> {
  const w = new WhereBuilder();
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  w.add('sa.shift_id = ?', filter.shift_id ? Number(filter.shift_id) : undefined);
  w.add('e.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  return paginate<ShiftAssignmentWithNames>(
    `${SELECT_ASSIGNMENT} ${w.sql()} ORDER BY sa.effective_from DESC, e.full_name`,
    `SELECT COUNT(*) FROM shift_assignments sa JOIN employees e ON e.id = sa.employee_id JOIN work_shifts s ON s.id = sa.shift_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getShiftAssignment(id: number): Promise<ShiftAssignmentWithNames> {
  const row = await queryOne<ShiftAssignmentWithNames>(`${SELECT_ASSIGNMENT} WHERE sa.id = ?`, [id]);
  if (!row) throw new NotFoundError('Phân ca');
  return row;
}

export async function createShiftAssignment(input: ShiftAssignmentInput): Promise<number> {
  await getShift(input.shift_id);
  return insertRow('shift_assignments', { ...input });
}

export async function updateShiftAssignment(id: number, input: ShiftAssignmentInput): Promise<void> {
  await getShiftAssignment(id);
  await getShift(input.shift_id);
  await updateRow('shift_assignments', id, { ...input });
}

export async function deleteShiftAssignment(id: number): Promise<void> {
  await getShiftAssignment(id);
  await deleteRow('shift_assignments', id);
}

/**
 * Xac dinh ca lam viec cua nhan vien vao 1 ngay:
 * - uu tien ca dieu chinh theo ngay (is_override = 1, tao tu lich ca keo-tha),
 * - sau do phan ca hieu luc (moi nhat) co ap dung thu do,
 * - neu khong co thi dung ca mac dinh.
 */
export async function resolveShift(employeeId: number, date: string, conn: Queryable = getPool()): Promise<WorkShift | null> {
  const weekday = isoWeekday(parseDate(date));
  // Ca dieu chinh "nghi ngay nay" (shift_id NULL): ngay nghi -> nhu ngay khong co lich, tra ca mac dinh
  const dayOff = await queryScalar<number>(
    'SELECT COUNT(*) FROM shift_assignments WHERE employee_id = ? AND is_override = 1 AND shift_id IS NULL AND effective_from <= ? AND effective_to >= ?',
    [employeeId, date, date],
    conn,
  );
  if (Number(dayOff)) return getDefaultShift(conn);
  const rows = await query<WorkShift & { weekdays: string }>(
    `SELECT s.*, sa.weekdays FROM shift_assignments sa
     JOIN work_shifts s ON s.id = sa.shift_id
     WHERE sa.employee_id = ? AND sa.effective_from <= ? AND (sa.effective_to IS NULL OR sa.effective_to >= ?)
       AND s.is_active = 1
     ORDER BY sa.is_override DESC, sa.effective_from DESC, sa.id DESC`,
    [employeeId, date, date],
    conn,
  );
  const match = rows.find((r) => r.weekdays.split(',').map(Number).includes(weekday));
  if (match) {
    const { weekdays: _weekdays, ...shift } = match;
    void _weekdays;
    return shift;
  }
  // Co phan ca nhung khong ap dung thu nay -> ngay nghi theo lich, van tra ca mac dinh de tinh cong neu co di lam
  return getDefaultShift(conn);
}
