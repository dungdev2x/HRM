import type { DateTimeString, Timestamps } from './common';

/** 5 vai tro he thong co san (khong xoa duoc). Co the tao them vai tro tuy chinh tai /roles. */
export const ROLES = ['admin', 'hr', 'accountant', 'manager', 'employee'] as const;
export type SystemRole = (typeof ROLES)[number];
/** Ma vai tro (roles.code): vai tro he thong hoac vai tro tuy chinh */
export type Role = string;

/** Ten mac dinh cua vai tro he thong (ten thuc te lay tu bang roles) */
export const ROLE_LABELS: Record<SystemRole, string> = {
  admin: 'Quản trị hệ thống',
  hr: 'Nhân sự',
  accountant: 'Kế toán',
  manager: 'Quản lý',
  employee: 'Nhân viên',
};

/** Ten hien thi cua vai tro: uu tien ten tu DB, du phong ten mac dinh / ma */
export function roleLabel(code: Role, name?: string | null): string {
  return name || ROLE_LABELS[code as SystemRole] || code;
}

/** Ban ghi bang users */
export interface User extends Timestamps {
  id: number;
  email: string;
  password_hash: string;
  full_name: string;
  role: Role;
  employee_id: number | null;
  is_active: boolean;
  last_login_at: DateTimeString | null;
}

/** User an toan de tra ve client (khong co password_hash) */
export type PublicUser = Omit<User, 'password_hash'> & {
  employee_code?: string | null;
  role_name?: string | null;
};

/** Thong tin luu trong phien dang nhap (JWT) */
export interface SessionUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  /** Ten vai tro tai thoi diem dang nhap */
  role_name: string;
  employee_id: number | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

/** Ban ghi bang roles */
export interface RoleRecord extends Timestamps {
  id: number;
  code: Role;
  name: string;
  description: string | null;
  /** Vai tro he thong: khong doi ma, khong xoa duoc */
  is_system: boolean;
}

export interface RoleWithStats extends RoleRecord {
  user_count: number;
  permission_count: number;
}

/** Ban ghi bang role_permissions */
export interface RolePermission {
  role_id: number;
  module: string;
  action: string;
}

/** Vai tro kem danh sach quyen dang 'module:action' */
export interface RoleDetail extends RoleWithStats {
  permissions: string[];
}
