import 'server-only';
import type { SessionUser } from '@/types';
import { query } from './db';
import { can, type Module } from './permissions';

/**
 * Pham vi du lieu nguoi dung duoc xem trong 1 module:
 * - all:  toan bo (co quyen manage hoac view_all)
 * - team: ban than + nhan vien cap duoi (quan ly co quyen approve)
 * - self: chi ban than
 */
export type AccessScope =
  | { kind: 'all' }
  | { kind: 'team'; employeeIds: number[] }
  | { kind: 'self'; employeeId: number | null };

/** Lay danh sach id nhan vien thuoc quyen quan ly (truc tiep hoac qua phong ban do minh lam truong phong) */
export async function getSubordinateIds(managerEmployeeId: number): Promise<number[]> {
  const rows = await query<{ id: number }>(
    `SELECT e.id FROM employees e
     WHERE e.deleted_at IS NULL AND (
       e.manager_id = ?
       OR e.department_id IN (SELECT d.id FROM departments d WHERE d.manager_id = ?)
     )`,
    [managerEmployeeId, managerEmployeeId],
  );
  return rows.map((r) => r.id);
}

export async function getAccessScope(user: SessionUser, module: Module): Promise<AccessScope> {
  if (can(user.role, module, 'manage') || can(user.role, module, 'view_all')) return { kind: 'all' };
  if (can(user.role, module, 'approve') && user.employee_id) {
    const subs = await getSubordinateIds(user.employee_id);
    return { kind: 'team', employeeIds: Array.from(new Set([user.employee_id, ...subs])) };
  }
  return { kind: 'self', employeeId: user.employee_id };
}

/**
 * Sinh dieu kien SQL loc theo pham vi.
 * @param column cot employee_id trong cau truy van, vd 'lr.employee_id'
 * @returns { clause, params } - clause rong neu scope = all
 */
export function scopeCondition(scope: AccessScope, column: string): { clause: string; params: number[] } {
  if (scope.kind === 'all') return { clause: '', params: [] };
  if (scope.kind === 'self') return { clause: `${column} = ?`, params: [scope.employeeId ?? -1] };
  if (scope.employeeIds.length === 0) return { clause: '1 = 0', params: [] };
  return { clause: `${column} IN (${scope.employeeIds.map(() => '?').join(',')})`, params: scope.employeeIds };
}

/** Kiem tra 1 nhan vien co nam trong pham vi khong */
export function inScope(scope: AccessScope, employeeId: number): boolean {
  if (scope.kind === 'all') return true;
  if (scope.kind === 'self') return scope.employeeId === employeeId;
  return scope.employeeIds.includes(employeeId);
}
