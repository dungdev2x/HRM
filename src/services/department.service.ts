import 'server-only';
import { insertRow, query, queryOne, queryScalar, updateRow, deleteRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, NotFoundError } from '@/lib/errors';
import type { DepartmentTreeNode, DepartmentWithStats } from '@/types';
import type { DepartmentInput } from '@/validations/organization';

const SELECT_DEPARTMENT = `
  SELECT d.*, p.name AS parent_name, m.full_name AS manager_name,
    (SELECT COUNT(*) FROM employees e
      WHERE e.department_id = d.id AND e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')) AS employee_count
  FROM departments d
  LEFT JOIN departments p ON p.id = d.parent_id
  LEFT JOIN employees m ON m.id = d.manager_id`;

export interface DepartmentFilter {
  search?: string;
  is_active?: string;
}

export async function listDepartments(filter: DepartmentFilter = {}): Promise<DepartmentWithStats[]> {
  const w = new WhereBuilder();
  w.like(['d.code', 'd.name'], filter.search);
  if (filter.is_active === '1' || filter.is_active === '0') w.raw('d.is_active = ?', Number(filter.is_active));
  return query<DepartmentWithStats>(`${SELECT_DEPARTMENT} ${w.sql()} ORDER BY d.name`, w.params);
}

export async function getDepartment(id: number): Promise<DepartmentWithStats> {
  const row = await queryOne<DepartmentWithStats>(`${SELECT_DEPARTMENT} WHERE d.id = ?`, [id]);
  if (!row) throw new NotFoundError('Phòng ban');
  return row;
}

/**
 * Xay dung cay to chuc tu danh sach phang.
 * Mac dinh chi lay phong ban dang hoat dong; truyen is_active = '' de lay tat ca.
 * Neu phong ban cha bi loc bo, phong ban con duoc dua len lam goc.
 */
export async function getDepartmentTree(filter: Pick<DepartmentFilter, 'is_active'> = { is_active: '1' }): Promise<DepartmentTreeNode[]> {
  const all = await listDepartments({ is_active: filter.is_active });
  const map = new Map<number, DepartmentTreeNode>(
    all.map((d) => [d.id, { ...d, employee_count: Number(d.employee_count), total_employee_count: 0, children: [] }]),
  );
  const roots: DepartmentTreeNode[] = [];
  for (const node of map.values()) {
    const parent = node.parent_id ? map.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  // Tong nhan su gom ca phong ban con; sap xep con theo ten
  const finalize = (node: DepartmentTreeNode): number => {
    node.children.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    node.total_employee_count = node.employee_count + node.children.reduce((s, c) => s + finalize(c), 0);
    return node.total_employee_count;
  };
  roots.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  roots.forEach(finalize);
  return roots;
}

/** Kiem tra viec dat parent_id co tao vong lap khong */
async function assertNoCycle(id: number, parentId: number | null): Promise<void> {
  let current = parentId;
  const visited = new Set<number>();
  while (current) {
    if (current === id) throw new AppError('Không thể chọn chính phòng ban này hoặc phòng ban con làm phòng ban cha', 422, { parent_id: ['Không thể chọn chính nó hoặc phòng ban con'] });
    if (visited.has(current)) break;
    visited.add(current);
    const row = await queryOne<{ parent_id: number | null }>('SELECT parent_id FROM departments WHERE id = ?', [current]);
    current = row?.parent_id ?? null;
  }
}

export async function createDepartment(input: DepartmentInput): Promise<number> {
  return insertRow('departments', { ...input });
}

export async function updateDepartment(id: number, input: DepartmentInput): Promise<void> {
  await getDepartment(id);
  await assertNoCycle(id, input.parent_id);
  await updateRow('departments', id, { ...input });
}

export async function deleteDepartment(id: number): Promise<void> {
  await getDepartment(id);
  const employees = Number((await queryScalar<number>('SELECT COUNT(*) FROM employees WHERE department_id = ? AND deleted_at IS NULL', [id])) ?? 0);
  if (employees > 0) throw new ConflictError(`Phòng ban đang có ${employees} nhân viên, không thể xóa`);
  const children = Number((await queryScalar<number>('SELECT COUNT(*) FROM departments WHERE parent_id = ?', [id])) ?? 0);
  if (children > 0) throw new ConflictError('Phòng ban có phòng ban con, không thể xóa');
  await deleteRow('departments', id);
}
