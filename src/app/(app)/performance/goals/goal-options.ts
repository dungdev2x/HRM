import 'server-only';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { employeeOptions } from '@/services/lookup.service';
import type { SelectOption, SessionUser } from '@/types';

/** Danh sach nhan vien nguoi dung duoc phep giao muc tieu (HR: tat ca; quan ly: cap duoi) */
export async function assignableEmployeeOptions(user: SessionUser): Promise<SelectOption[]> {
  const all = await employeeOptions();
  if (can(user.role, 'performance', 'manage')) return all;
  const scope = await getAccessScope(user, 'performance');
  if (scope.kind !== 'team') return [];
  const ids = new Set(scope.employeeIds.filter((id) => id !== user.employee_id));
  return all.filter((o) => ids.has(Number(o.value)));
}
