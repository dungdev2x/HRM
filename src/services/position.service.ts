import 'server-only';
import { deleteRow, insertRow, query, queryOne, queryScalar, updateRow, WhereBuilder } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import type { PositionWithDepartment } from '@/types';
import type { PositionInput } from '@/validations/organization';

const SELECT_POSITION = `
  SELECT p.*, d.name AS department_name,
    (SELECT COUNT(*) FROM employees e WHERE e.position_id = p.id AND e.deleted_at IS NULL
      AND e.status NOT IN ('resigned','terminated')) AS employee_count
  FROM positions p
  LEFT JOIN departments d ON d.id = p.department_id`;

export interface PositionFilter {
  search?: string;
  department_id?: string;
}

export async function listPositions(filter: PositionFilter = {}): Promise<PositionWithDepartment[]> {
  const w = new WhereBuilder();
  w.like(['p.code', 'p.name'], filter.search);
  w.add('p.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  return query<PositionWithDepartment>(`${SELECT_POSITION} ${w.sql()} ORDER BY p.level DESC, p.name`, w.params);
}

export async function getPosition(id: number): Promise<PositionWithDepartment> {
  const row = await queryOne<PositionWithDepartment>(`${SELECT_POSITION} WHERE p.id = ?`, [id]);
  if (!row) throw new NotFoundError('Chức vụ');
  return row;
}

export async function createPosition(input: PositionInput): Promise<number> {
  return insertRow('positions', { ...input });
}

export async function updatePosition(id: number, input: PositionInput): Promise<void> {
  await getPosition(id);
  await updateRow('positions', id, { ...input });
}

export async function deletePosition(id: number): Promise<void> {
  await getPosition(id);
  const used = Number((await queryScalar<number>('SELECT COUNT(*) FROM employees WHERE position_id = ? AND deleted_at IS NULL', [id])) ?? 0);
  if (used > 0) throw new ConflictError(`Chức vụ đang được gán cho ${used} nhân viên, không thể xóa`);
  await deleteRow('positions', id);
}
