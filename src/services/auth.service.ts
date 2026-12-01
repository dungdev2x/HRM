import 'server-only';
import bcrypt from 'bcryptjs';
import type { NextRequest } from 'next/server';
import { writeAudit } from '@/lib/audit';
import { execute, queryOne } from '@/lib/db';
import { AppError, UnauthorizedError } from '@/lib/errors';
import { roleLabel, type SessionUser, type User } from '@/types';
import type { ChangePasswordInput, LoginSchemaInput } from '@/validations/auth';
import {
  assertPasswordPolicy,
  clearFailedAttempts,
  invalidateUserAuthState,
  lockedMinutesLeft,
  recordFailedAttempt,
} from './security.service';

export const BCRYPT_ROUNDS = 10;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export interface AuthenticateResult {
  user: SessionUser;
  sessionVersion: number;
  twoFactorEnabled: boolean;
}

interface LoginRow extends User {
  role_name: string | null;
  session_version: number;
  two_factor_enabled: boolean;
}

/** Thong tin phien tu DB (dung sau buoc 2FA) */
export async function loadSessionUser(userId: number): Promise<AuthenticateResult> {
  const row = await queryOne<LoginRow>(
    `SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.employee_id, u.is_active, u.last_login_at,
            u.created_at, u.updated_at, u.session_version, u.two_factor_enabled, r.name AS role_name
     FROM users u LEFT JOIN roles r ON r.code = u.role WHERE u.id = ?`,
    [userId],
  );
  if (!row || !row.is_active) throw new UnauthorizedError('Tài khoản không khả dụng');
  return {
    user: {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      role_name: roleLabel(row.role, row.role_name),
      employee_id: row.employee_id,
    },
    sessionVersion: Number(row.session_version),
    twoFactorEnabled: row.two_factor_enabled,
  };
}

/**
 * Xac thuc email/mat khau.
 * - Tai khoan dang bi tam khoa -> tu choi.
 * - Sai mat khau -> tang dem, khoa khi vuot nguong (security.max_login_attempts).
 * - Dung -> xoa dem. Neu bat 2FA, nguoi goi phai yeu cau them buoc nhap ma.
 */
export async function authenticate(input: LoginSchemaInput, req?: NextRequest): Promise<AuthenticateResult> {
  const row = await queryOne<LoginRow>(
    `SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.employee_id, u.is_active, u.last_login_at,
            u.created_at, u.updated_at, u.session_version, u.two_factor_enabled, r.name AS role_name
     FROM users u LEFT JOIN roles r ON r.code = u.role WHERE u.email = ?`,
    [input.email],
  );
  if (row) {
    const mins = await lockedMinutesLeft(row.id);
    if (mins > 0) throw new UnauthorizedError(`Tài khoản đang tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau ${mins} phút.`);
  }
  if (!row || !(await bcrypt.compare(input.password, row.password_hash))) {
    if (row) {
      const result = await recordFailedAttempt(row.id);
      await writeAudit({
        user: null,
        action: result.locked ? 'account_locked' : 'login_failed',
        entity: 'user',
        entityId: row.id,
        description: result.locked ? `Tạm khóa ${result.lockoutMinutes} phút: ${input.email}` : `Sai mật khẩu: ${input.email}`,
        req,
      });
      if (result.locked) {
        throw new UnauthorizedError(`Đăng nhập sai quá nhiều lần. Tài khoản bị tạm khóa ${result.lockoutMinutes} phút.`);
      }
      if (result.remaining <= 2) throw new UnauthorizedError(`Email hoặc mật khẩu không đúng (còn ${result.remaining} lần thử)`);
    } else {
      await writeAudit({ user: null, action: 'login_failed', entity: 'user', description: `Email không tồn tại: ${input.email}`, req });
    }
    throw new UnauthorizedError('Email hoặc mật khẩu không đúng');
  }
  if (!row.is_active) throw new UnauthorizedError('Tài khoản đã bị khóa');
  await clearFailedAttempts(row.id);
  return {
    user: {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      role_name: roleLabel(row.role, row.role_name),
      employee_id: row.employee_id,
    },
    sessionVersion: Number(row.session_version),
    twoFactorEnabled: row.two_factor_enabled,
  };
}

/** Ghi nhan dang nhap hoan tat */
export async function markLoggedIn(userId: number): Promise<void> {
  await execute('UPDATE users SET last_login_at = NOW(), failed_login_count = 0, locked_until = NULL WHERE id = ?', [userId]);
}

/**
 * Doi mat khau: kiem tra chinh sach, tang session_version (dang xuat cac thiet bi khac).
 * @returns session_version moi de cap lai cookie cho thiet bi hien tai
 */
export async function changePassword(userId: number, input: ChangePasswordInput): Promise<number> {
  const user = await queryOne<User & { session_version: number }>(
    'SELECT id, email, password_hash, full_name, role, employee_id, is_active, last_login_at, created_at, updated_at, session_version FROM users WHERE id = ?',
    [userId],
  );
  if (!user) throw new UnauthorizedError();
  if (!(await bcrypt.compare(input.current_password, user.password_hash))) {
    throw new AppError('Mật khẩu hiện tại không đúng', 422, { current_password: ['Mật khẩu hiện tại không đúng'] });
  }
  if (input.current_password === input.new_password) {
    throw new AppError('Mật khẩu mới phải khác mật khẩu hiện tại', 422, { new_password: ['Mật khẩu mới phải khác mật khẩu hiện tại'] });
  }
  await assertPasswordPolicy(input.new_password);
  await execute(
    'UPDATE users SET password_hash = ?, password_changed_at = NOW(), session_version = session_version + 1 WHERE id = ?',
    [await hashPassword(input.new_password), userId],
  );
  invalidateUserAuthState(userId);
  return Number(user.session_version) + 1;
}
