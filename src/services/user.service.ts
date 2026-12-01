import 'server-only';
import { deleteRow, execute, insertRow, paginate, queryOne, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { SUPER_ADMIN_ROLE } from '@/lib/permissions';
import type { Paginated, PublicUser, SessionUser } from '@/types';
import type { CreateUserInput, UpdateUserInput } from '@/validations/user';
import { hashPassword } from './auth.service';
import { roleExists } from './role.service';
import { assertPasswordPolicy, invalidateUserAuthState } from './security.service';

const SELECT_USER = `
  SELECT u.id, u.email, u.full_name, u.role, u.employee_id, u.is_active, u.last_login_at,
         u.created_at, u.updated_at, e.employee_code, r.name AS role_name
  FROM users u
  LEFT JOIN employees e ON e.id = u.employee_id
  LEFT JOIN roles r ON r.code = u.role`;

export interface UserFilter {
  search?: string;
  role?: string;
  is_active?: string;
}

export async function listUsers(filter: UserFilter, page: number, pageSize: number): Promise<Paginated<PublicUser>> {
  const w = new WhereBuilder();
  w.like(['u.email', 'u.full_name', 'e.employee_code'], filter.search);
  w.add('u.role = ?', filter.role);
  if (filter.is_active === '1' || filter.is_active === '0') w.raw('u.is_active = ?', Number(filter.is_active));
  return paginate<PublicUser>(
    `${SELECT_USER} ${w.sql()} ORDER BY u.created_at DESC`,
    `SELECT COUNT(*) FROM users u LEFT JOIN employees e ON e.id = u.employee_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getUser(id: number): Promise<PublicUser> {
  const row = await queryOne<PublicUser>(`${SELECT_USER} WHERE u.id = ?`, [id]);
  if (!row) throw new NotFoundError('Người dùng');
  return row;
}

/**
 * Kiem tra vai tro hop le va quy tac: chi quan tri he thong moi duoc
 * cap / thu hoi vai tro quan tri (tranh tu nang quyen).
 */
async function assertRoleAssignable(role: string, actor: SessionUser, previousRole?: string): Promise<void> {
  if (!(await roleExists(role))) throw new AppError('Vai trò không tồn tại', 422, { role: ['Vai trò không tồn tại'] });
  const touchesAdmin = role === SUPER_ADMIN_ROLE || previousRole === SUPER_ADMIN_ROLE;
  if (touchesAdmin && actor.role !== SUPER_ADMIN_ROLE) {
    throw new ForbiddenError('Chỉ Quản trị hệ thống mới được cấp hoặc thu hồi vai trò quản trị');
  }
}

export async function createUser(input: CreateUserInput, actor: SessionUser): Promise<number> {
  await assertRoleAssignable(input.role, actor);
  await assertPasswordPolicy(input.password, 'password');
  const { password, ...rest } = input;
  return insertRow('users', { ...rest, password_hash: await hashPassword(password), password_changed_at: new Date() });
}

export async function updateUser(id: number, input: UpdateUserInput, actor: SessionUser): Promise<void> {
  const current = await getUser(id);
  await assertRoleAssignable(input.role, actor, current.role);
  if (id === actor.id && current.role === SUPER_ADMIN_ROLE && (!input.is_active || input.role !== SUPER_ADMIN_ROLE)) {
    throw new AppError('Không thể tự khóa hoặc hạ quyền tài khoản quản trị của chính mình', 422);
  }
  if (input.password) await assertPasswordPolicy(input.password, 'password');
  const { password, ...rest } = input;
  await updateRow('users', id, {
    ...rest,
    password_hash: password ? await hashPassword(password) : undefined,
    password_changed_at: password ? new Date() : undefined,
  });
  // Doi mat khau / khoa tai khoan -> dang xuat cac phien hien co cua user do
  if (password || !input.is_active) await execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [id]);
  invalidateUserAuthState(id);
}

export async function deleteUser(id: number, actorId: number): Promise<void> {
  if (id === actorId) throw new AppError('Không thể xóa tài khoản đang đăng nhập', 422);
  await getUser(id);
  await deleteRow('users', id);
}
