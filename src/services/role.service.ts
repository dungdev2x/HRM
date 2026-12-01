import 'server-only';
import { execute, insertRow, query, queryOne, queryScalar, transaction, updateRow } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { reloadPermissions } from '@/lib/permission-cache';
import { defaultPermissionsFor, SUPER_ADMIN_ROLE } from '@/lib/permissions';
import type { RoleDetail, RoleRecord, RoleWithStats, SelectOption } from '@/types';
import type { CreateRoleInput, RolePermissionsInput, UpdateRoleInput } from '@/validations/role';

const SELECT_ROLE = `
  SELECT r.*,
    (SELECT COUNT(*) FROM users u WHERE u.role = r.code) AS user_count,
    (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = r.id) AS permission_count
  FROM roles r`;

export async function listRoles(): Promise<RoleWithStats[]> {
  return query<RoleWithStats>(`${SELECT_ROLE} ORDER BY r.is_system DESC, r.id`);
}

export async function getRole(id: number): Promise<RoleDetail> {
  const role = await queryOne<RoleWithStats>(`${SELECT_ROLE} WHERE r.id = ?`, [id]);
  if (!role) throw new NotFoundError('Vai trò');
  const perms = await query<{ module: string; action: string }>(
    'SELECT module, action FROM role_permissions WHERE role_id = ? ORDER BY module, action',
    [id],
  );
  return { ...role, permissions: perms.map((p) => `${p.module}:${p.action}`) };
}

/** Toan bo vai tro kem danh sach quyen (dung lam mau khi tao vai tro moi) */
export async function listRolesWithPermissions(): Promise<RoleDetail[]> {
  const [roles, perms] = await Promise.all([
    listRoles(),
    query<{ role_id: number; module: string; action: string }>('SELECT role_id, module, action FROM role_permissions'),
  ]);
  return roles.map((r) => ({
    ...r,
    permissions: perms.filter((p) => p.role_id === r.id).map((p) => `${p.module}:${p.action}`),
  }));
}

/** Lua chon vai tro cho form nguoi dung */
export async function roleOptions(): Promise<SelectOption[]> {
  const rows = await query<RoleRecord>('SELECT * FROM roles ORDER BY is_system DESC, id');
  return rows.map((r) => ({ value: r.code, label: r.name }));
}

/** Kiem tra ma vai tro ton tai (dung khi tao/sua nguoi dung) */
export async function roleExists(code: string): Promise<boolean> {
  return Number((await queryScalar<number>('SELECT COUNT(*) FROM roles WHERE code = ?', [code])) ?? 0) > 0;
}

/** Co bat ky quyen nao tren 1 chuc nang thi phai co quyen 'view' (truy cap) chuc nang do */
function withRequiredView(keys: string[]): string[] {
  const set = new Set(keys);
  for (const k of keys) set.add(`${k.split(':')[0]}:view`);
  return [...set];
}

async function writePermissions(roleId: number, rawKeys: string[], conn: Parameters<typeof execute>[2]): Promise<void> {
  const keys = withRequiredView(rawKeys);
  await execute('DELETE FROM role_permissions WHERE role_id = ?', [roleId], conn);
  if (keys.length === 0) return;
  const rows = keys.map((k) => k.split(':'));
  await execute(
    `INSERT INTO role_permissions (role_id, module, action) VALUES ${rows.map(() => '(?, ?, ?)').join(', ')}`,
    rows.flatMap(([module, action]) => [roleId, module, action]),
    conn,
  );
}

export async function createRole(input: CreateRoleInput): Promise<number> {
  if (await roleExists(input.code)) {
    throw new AppError('Mã vai trò đã tồn tại', 422, { code: ['Mã vai trò đã tồn tại'] });
  }
  const id = await transaction(async (conn) => {
    const roleId = await insertRow(
      'roles',
      { code: input.code, name: input.name, description: input.description, is_system: false },
      conn,
    );
    if (input.permissions) {
      await writePermissions(roleId, input.permissions, conn);
    } else if (input.copy_from_role_id) {
      await execute(
        `INSERT INTO role_permissions (role_id, module, action)
         SELECT ?, module, action FROM role_permissions WHERE role_id = ?`,
        [roleId, input.copy_from_role_id],
        conn,
      );
    }
    return roleId;
  });
  await reloadPermissions();
  return id;
}

export async function updateRole(id: number, input: UpdateRoleInput): Promise<void> {
  await getRole(id);
  await updateRow('roles', id, { name: input.name, description: input.description });
}

/** Cap nhat toan bo quyen cua vai tro */
export async function setRolePermissions(id: number, input: RolePermissionsInput): Promise<void> {
  const role = await getRole(id);
  if (role.code === SUPER_ADMIN_ROLE) {
    throw new ForbiddenError('Vai trò Quản trị hệ thống luôn có toàn quyền, không thể thay đổi');
  }
  await transaction((conn) => writePermissions(id, input.permissions, conn));
  await reloadPermissions();
}

/** Khoi phuc quyen mac dinh (chi vai tro he thong) */
export async function resetRolePermissions(id: number): Promise<void> {
  const role = await getRole(id);
  if (!role.is_system) throw new AppError('Chỉ khôi phục được quyền mặc định của vai trò hệ thống', 422);
  if (role.code === SUPER_ADMIN_ROLE) return;
  await transaction((conn) => writePermissions(id, defaultPermissionsFor(role.code), conn));
  await reloadPermissions();
}

export async function deleteRole(id: number): Promise<void> {
  const role = await getRole(id);
  if (role.is_system) throw new ConflictError('Không thể xóa vai trò hệ thống');
  if (role.user_count > 0) throw new ConflictError(`Vai trò đang được gán cho ${role.user_count} người dùng, không thể xóa`);
  await execute('DELETE FROM roles WHERE id = ?', [id]);
  await reloadPermissions();
}

/** Danh sach nguoi dung thuoc vai tro */
export async function listRoleUsers(code: string): Promise<{ id: number; email: string; full_name: string; is_active: boolean }[]> {
  return query('SELECT id, email, full_name, is_active FROM users WHERE role = ? ORDER BY full_name', [code]);
}
