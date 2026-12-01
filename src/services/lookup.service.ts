import 'server-only';
import { query } from '@/lib/db';
import type { SelectOption } from '@/types';

/**
 * Cac ham lay danh sach lua chon (dropdown) dung chung cho nhieu form.
 */

export async function departmentOptions(activeOnly = true): Promise<SelectOption[]> {
  const rows = await query<{ id: number; code: string; name: string }>(
    `SELECT id, code, name FROM departments ${activeOnly ? 'WHERE is_active = 1' : ''} ORDER BY name`,
  );
  return rows.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }));
}

export async function positionOptions(activeOnly = true): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string; department_name: string | null }>(
    `SELECT p.id, p.name, d.name AS department_name
     FROM positions p LEFT JOIN departments d ON d.id = p.department_id
     ${activeOnly ? 'WHERE p.is_active = 1' : ''} ORDER BY p.level DESC, p.name`,
  );
  return rows.map((r) => ({ value: r.id, label: r.department_name ? `${r.name} - ${r.department_name}` : r.name }));
}

/** Nhan vien dang lam viec (khong gom nghi viec / da xoa) */
export async function employeeOptions(opts: { includeInactive?: boolean; departmentId?: number } = {}): Promise<SelectOption[]> {
  const where: string[] = ['e.deleted_at IS NULL'];
  const params: number[] = [];
  if (!opts.includeInactive) where.push("e.status NOT IN ('resigned','terminated')");
  if (opts.departmentId) {
    where.push('e.department_id = ?');
    params.push(opts.departmentId);
  }
  const rows = await query<{ id: number; employee_code: string; full_name: string }>(
    `SELECT e.id, e.employee_code, e.full_name FROM employees e WHERE ${where.join(' AND ')} ORDER BY e.full_name`,
    params,
  );
  return rows.map((r) => ({ value: r.id, label: `${r.full_name} (${r.employee_code})` }));
}

/** Lua chon nam (nam hien tai +- range) */
export function yearOptions(range = 3): SelectOption[] {
  const current = new Date().getFullYear();
  const list: SelectOption[] = [];
  for (let y = current + 1; y >= current - range; y--) list.push({ value: y, label: String(y) });
  return list;
}

export function monthOptions(): SelectOption[] {
  return Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `Tháng ${i + 1}` }));
}
