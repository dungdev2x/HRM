import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { execute, getPool, query, queryOne, queryScalar, type Queryable } from '@/lib/db';
import { AppError, NotFoundError, UnauthorizedError } from '@/lib/errors';
import { appUrl, escapeHtml, renderEmail, sendEmailNow } from '@/lib/mailer';
import { checkPasswordPolicy, describePasswordPolicy, type PasswordPolicy } from '@/lib/password-policy';
import { decryptSecret, encryptSecret } from '@/lib/secret-box';
import {
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  totpAuthUrl,
  verifyTotp,
} from '@/lib/totp';
import type { SecurityPolicy, TwoFactorSetup, UserAuthState, UserSecurityInfo } from '@/types/security';
import { getSettings } from './settings.service';

// ------------------------------------------------------------------
// Chinh sach (cache 30 giay)
// ------------------------------------------------------------------

declare global {
  // eslint-disable-next-line no-var
  var __hrmSecurityPolicy: { at: number; value: SecurityPolicy } | undefined;
  // eslint-disable-next-line no-var
  var __hrmAuthStateCache: Map<number, { at: number; value: UserAuthState | null }> | undefined;
}

const POLICY_TTL = 30_000;
const AUTH_STATE_TTL = 15_000;

export async function getSecurityPolicy(): Promise<SecurityPolicy> {
  const cached = globalThis.__hrmSecurityPolicy;
  if (cached && Date.now() - cached.at < POLICY_TTL) return cached.value;
  const s = await getSettings('security');
  const num = (k: string, d: number): number => {
    const v = Number(s[k]);
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  const value: SecurityPolicy = {
    maxLoginAttempts: num('security.max_login_attempts', 5),
    lockoutMinutes: num('security.lockout_minutes', 15),
    password: {
      minLength: num('security.password_min_length', 8),
      requireComplexity: s['security.password_require_complexity'] !== '0' && s['security.password_require_complexity'] !== 'false',
    },
    require2faRoles: (s['security.require_2fa_roles'] ?? '')
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean),
    sessionHours: num('security.session_hours', Number(process.env.AUTH_SESSION_HOURS ?? 12)),
  };
  globalThis.__hrmSecurityPolicy = { at: Date.now(), value };
  return value;
}

/** Nem loi 422 neu mat khau vi pham chinh sach */
export async function assertPasswordPolicy(password: string, field = 'new_password'): Promise<void> {
  const policy = (await getSecurityPolicy()).password;
  const errors = checkPasswordPolicy(password, policy);
  if (errors.length) throw new AppError(errors[0], 422, { [field]: errors });
}

export async function passwordPolicyHint(): Promise<string> {
  return describePasswordPolicy((await getSecurityPolicy()).password);
}

export async function getPasswordPolicy(): Promise<PasswordPolicy> {
  return (await getSecurityPolicy()).password;
}

// ------------------------------------------------------------------
// Trang thai phien (kiem tra moi request, cache 15 giay)
// ------------------------------------------------------------------

export async function getUserAuthState(userId: number): Promise<UserAuthState | null> {
  const cache = (globalThis.__hrmAuthStateCache ??= new Map());
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < AUTH_STATE_TTL) return hit.value;
  const row = await queryOne<UserAuthState>(
    'SELECT id, role, is_active, session_version, two_factor_enabled FROM users WHERE id = ?',
    [userId],
  );
  cache.set(userId, { at: Date.now(), value: row });
  return row;
}

export function invalidateUserAuthState(userId: number): void {
  globalThis.__hrmAuthStateCache?.delete(userId);
}

/** Dang xuat moi thiet bi cua user: tang session_version */
export async function revokeAllSessions(userId: number, conn: Queryable = getPool()): Promise<number> {
  await execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [userId], conn);
  invalidateUserAuthState(userId);
  return Number((await queryScalar<number>('SELECT session_version FROM users WHERE id = ?', [userId], conn)) ?? 1);
}

/** User co bi bat buoc bat 2FA ma chua bat khong */
export async function mustEnrollTwoFactor(state: UserAuthState): Promise<boolean> {
  if (state.two_factor_enabled) return false;
  return (await getSecurityPolicy()).require2faRoles.includes(state.role);
}

// ------------------------------------------------------------------
// Khoa tai khoan khi dang nhap sai
// ------------------------------------------------------------------

export interface FailedAttemptResult {
  locked: boolean;
  remaining: number;
  lockoutMinutes: number;
}

/** Ghi nhan 1 lan sai (mat khau hoac ma 2FA); khoa tai khoan neu vuot nguong */
export async function recordFailedAttempt(userId: number): Promise<FailedAttemptResult> {
  const policy = await getSecurityPolicy();
  await execute('UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?', [userId]);
  const failed = Number((await queryScalar<number>('SELECT failed_login_count FROM users WHERE id = ?', [userId])) ?? 0);
  if (failed >= policy.maxLoginAttempts) {
    await execute('UPDATE users SET failed_login_count = 0, locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id = ?', [
      policy.lockoutMinutes,
      userId,
    ]);
    return { locked: true, remaining: 0, lockoutMinutes: policy.lockoutMinutes };
  }
  return { locked: false, remaining: policy.maxLoginAttempts - failed, lockoutMinutes: policy.lockoutMinutes };
}

/** So phut con bi khoa (0 = khong khoa) */
export async function lockedMinutesLeft(userId: number): Promise<number> {
  const row = await queryOne<{ mins: number | null }>(
    'SELECT IF(locked_until > NOW(), CEIL(TIMESTAMPDIFF(SECOND, NOW(), locked_until) / 60), 0) AS mins FROM users WHERE id = ?',
    [userId],
  );
  return Number(row?.mins ?? 0);
}

export async function clearFailedAttempts(userId: number): Promise<void> {
  await execute('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?', [userId]);
}

// ------------------------------------------------------------------
// Gioi han tan suat (DB) - dung cho quen mat khau
// ------------------------------------------------------------------

/** Ghi nhan 1 lan goi; tra ve false neu vuot qua max lan trong windowMinutes */
export async function hitRateLimit(bucket: string, max: number, windowMinutes: number): Promise<boolean> {
  const count = Number(
    (await queryScalar<number>(
      'SELECT COUNT(*) FROM auth_rate_limits WHERE bucket = ? AND created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)',
      [bucket.slice(0, 191), windowMinutes],
    )) ?? 0,
  );
  if (count >= max) return false;
  await execute('INSERT INTO auth_rate_limits (bucket) VALUES (?)', [bucket.slice(0, 191)]);
  return true;
}

// ------------------------------------------------------------------
// Xac thuc 2 buoc (TOTP)
// ------------------------------------------------------------------

interface TwoFactorRow {
  id: number;
  email: string;
  password_hash: string;
  two_factor_secret: string | null;
  two_factor_enabled: boolean;
  two_factor_recovery_codes: string[] | null;
}

/** Doc cot JSON dang chuoi (CAST) roi tu parse - tranh nhanh JSON nhi phan cua typeCast */
function parseCodes(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : null;
  } catch {
    return null;
  }
}

async function loadTwoFactorRow(userId: number): Promise<TwoFactorRow> {
  const row = await queryOne<Omit<TwoFactorRow, 'two_factor_recovery_codes'> & { codes: string | null }>(
    `SELECT id, email, password_hash, two_factor_secret, two_factor_enabled,
            CAST(two_factor_recovery_codes AS CHAR) AS codes
     FROM users WHERE id = ?`,
    [userId],
  );
  if (!row) throw new NotFoundError('Người dùng');
  const { codes, ...rest } = row;
  return { ...rest, two_factor_recovery_codes: parseCodes(codes) };
}

/** Bat dau thiet lap: sinh khoa moi (chua bat), tra ve QR */
export async function startTwoFactorSetup(userId: number): Promise<TwoFactorSetup> {
  const row = await loadTwoFactorRow(userId);
  if (row.two_factor_enabled) throw new AppError('Xác thực 2 bước đang bật. Tắt trước khi thiết lập lại.', 422);
  const secret = generateTotpSecret();
  await execute('UPDATE users SET two_factor_secret = ? WHERE id = ?', [encryptSecret(secret), userId]);
  const otpauth = totpAuthUrl(secret, row.email);
  return { secret, otpauth_url: otpauth, qr_data_url: await QRCode.toDataURL(otpauth, { margin: 1, width: 220 }) };
}

/** Xac nhan ma lan dau -> bat 2FA, tra ve ma khoi phuc (chi hien 1 lan) */
export async function enableTwoFactor(userId: number, code: string): Promise<string[]> {
  const row = await loadTwoFactorRow(userId);
  if (row.two_factor_enabled) throw new AppError('Xác thực 2 bước đã được bật', 422);
  if (!row.two_factor_secret) throw new AppError('Chưa tạo mã thiết lập. Vui lòng bắt đầu lại.', 422);
  if (!verifyTotp(decryptSecret(row.two_factor_secret), code)) {
    throw new AppError('Mã xác thực không đúng', 422, { code: ['Mã xác thực không đúng hoặc đã hết hạn'] });
  }
  const codes = generateRecoveryCodes(8);
  await execute('UPDATE users SET two_factor_enabled = 1, two_factor_recovery_codes = ? WHERE id = ?', [
    JSON.stringify(codes.map(hashRecoveryCode)),
    userId,
  ]);
  invalidateUserAuthState(userId);
  return codes;
}

/** Tat 2FA: can mat khau + ma (TOTP hoac ma khoi phuc) */
export async function disableTwoFactor(userId: number, password: string, code: string): Promise<void> {
  const row = await loadTwoFactorRow(userId);
  if (!row.two_factor_enabled) throw new AppError('Xác thực 2 bước chưa bật', 422);
  if (!(await bcrypt.compare(password, row.password_hash))) {
    throw new AppError('Mật khẩu không đúng', 422, { password: ['Mật khẩu không đúng'] });
  }
  if (!(await verifySecondFactor(userId, code))) {
    throw new AppError('Mã xác thực không đúng', 422, { code: ['Mã xác thực không đúng'] });
  }
  await resetTwoFactor(userId);
}

/** Quan tri vien dat lai 2FA cho user (khi mat dien thoai) */
export async function resetTwoFactor(userId: number): Promise<void> {
  await execute(
    'UPDATE users SET two_factor_enabled = 0, two_factor_secret = NULL, two_factor_recovery_codes = NULL WHERE id = ?',
    [userId],
  );
  invalidateUserAuthState(userId);
}

/** Kiem tra ma buoc 2: TOTP 6 so hoac ma khoi phuc (dung 1 lan) */
export async function verifySecondFactor(userId: number, code: string): Promise<boolean> {
  const row = await loadTwoFactorRow(userId);
  if (!row.two_factor_secret) return false;
  const clean = code.trim();
  if (/^\d{6}$/.test(clean.replace(/\s/g, ''))) return verifyTotp(decryptSecret(row.two_factor_secret), clean);
  const hash = hashRecoveryCode(clean);
  const codes = row.two_factor_recovery_codes ?? [];
  if (!codes.includes(hash)) return false;
  await execute('UPDATE users SET two_factor_recovery_codes = ? WHERE id = ?', [JSON.stringify(codes.filter((c) => c !== hash)), userId]);
  return true;
}

// ------------------------------------------------------------------
// Thong tin bao mat (trang ho so / quan tri)
// ------------------------------------------------------------------

export async function getUserSecurityInfo(userId: number): Promise<UserSecurityInfo> {
  const row = await queryOne<{
    two_factor_enabled: boolean;
    codes: string | null;
    failed_login_count: number;
    locked_until: string | null;
    is_locked: number;
    password_changed_at: string | null;
    last_login_at: string | null;
    email_enabled: boolean | null;
  }>(
    `SELECT u.two_factor_enabled, CAST(u.two_factor_recovery_codes AS CHAR) AS codes, u.failed_login_count, u.locked_until,
            (u.locked_until IS NOT NULL AND u.locked_until > NOW()) AS is_locked,
            u.password_changed_at, u.last_login_at, ns.email_enabled
     FROM users u LEFT JOIN user_notification_settings ns ON ns.user_id = u.id WHERE u.id = ?`,
    [userId],
  );
  if (!row) throw new NotFoundError('Người dùng');
  return {
    two_factor_enabled: row.two_factor_enabled,
    recovery_codes_left: parseCodes(row.codes)?.length ?? 0,
    failed_login_count: Number(row.failed_login_count),
    locked_until: row.locked_until,
    is_locked: Number(row.is_locked) === 1,
    password_changed_at: row.password_changed_at,
    last_login_at: row.last_login_at,
    email_notifications: row.email_enabled ?? true,
  };
}

export async function setEmailNotifications(userId: number, enabled: boolean): Promise<void> {
  await execute(
    'INSERT INTO user_notification_settings (user_id, email_enabled) VALUES (?, ?) ON DUPLICATE KEY UPDATE email_enabled = VALUES(email_enabled)',
    [userId, enabled],
  );
}

// ------------------------------------------------------------------
// Quen / dat lai mat khau
// ------------------------------------------------------------------

const RESET_TTL_MINUTES = 30;
const sha256 = (v: string): string => createHash('sha256').update(v).digest('hex');

/**
 * Tao link dat lai mat khau va gui email.
 * Luon im lang (khong bao email co ton tai hay khong); gioi han 3 lan / 15 phut moi email va 10 lan / 15 phut moi IP.
 */
export async function requestPasswordReset(email: string, ip: string | null): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const ipOk = ip ? await hitRateLimit(`reset:ip:${ip}`, 10, 15) : true;
  const emailOk = await hitRateLimit(`reset:email:${normalized}`, 3, 15);
  if (!ipOk || !emailOk) {
    throw new AppError('Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau 15 phút.', 429);
  }
  const user = await queryOne<{ id: number; full_name: string; is_active: boolean }>(
    'SELECT id, full_name, is_active FROM users WHERE email = ?',
    [normalized],
  );
  if (!user || !user.is_active) return;

  const token = randomBytes(32).toString('hex');
  await execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [user.id]);
  await execute(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_ip) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)',
    [user.id, sha256(token), RESET_TTL_MINUTES, ip],
  );
  const link = appUrl(`/reset-password?token=${token}`);
  await sendEmailNow({
    to: normalized,
    toName: user.full_name,
    subject: 'Đặt lại mật khẩu HRM',
    category: 'password_reset',
    html: renderEmail(
      'Đặt lại mật khẩu',
      `<p>Xin chào ${escapeHtml(user.full_name)},</p>
       <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${escapeHtml(normalized)}</strong>.
       Liên kết có hiệu lực trong ${RESET_TTL_MINUTES} phút và chỉ dùng được một lần.</p>
       <p>Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này. Mật khẩu của bạn vẫn giữ nguyên.</p>`,
      { label: 'Đặt lại mật khẩu', url: link },
    ),
    text: `Đặt lại mật khẩu HRM (hiệu lực ${RESET_TTL_MINUTES} phút): ${link}`,
  });
}

/** Kiem tra token con hieu luc (dung cho trang dat lai) */
export async function isResetTokenValid(token: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const n = await queryScalar<number>(
    'SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()',
    [sha256(token)],
  );
  return Number(n ?? 0) > 0;
}

/** Dat mat khau moi tu token; dang xuat moi thiet bi; tra ve user id */
export async function resetPasswordWithToken(token: string, newPassword: string): Promise<number> {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new UnauthorizedError('Liên kết đặt lại mật khẩu không hợp lệ');
  const row = await queryOne<{ id: number; user_id: number }>(
    'SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()',
    [sha256(token)],
  );
  if (!row) throw new UnauthorizedError('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn');
  await assertPasswordPolicy(newPassword);
  const hash = await bcrypt.hash(newPassword, 10);
  await execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [row.id]);
  await execute(
    `UPDATE users SET password_hash = ?, password_changed_at = NOW(), failed_login_count = 0, locked_until = NULL,
       session_version = session_version + 1 WHERE id = ?`,
    [hash, row.user_id],
  );
  invalidateUserAuthState(row.user_id);
  return row.user_id;
}

/** Xoa du lieu het han (dung cho tac vu don dep) */
export async function purgeExpiredSecurityData(): Promise<number> {
  const a = await execute('DELETE FROM auth_rate_limits WHERE created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)');
  const b = await execute('DELETE FROM password_reset_tokens WHERE expires_at < DATE_SUB(NOW(), INTERVAL 7 DAY)');
  return a.affectedRows + b.affectedRows;
}

/** So lan dang nhap sai gan day cua 1 email (khong ton tai -> 0) - dung cho thong bao */
export async function userIdByEmail(email: string): Promise<number | null> {
  const rows = await query<{ id: number }>('SELECT id FROM users WHERE email = ?', [email.trim().toLowerCase()]);
  return rows[0]?.id ?? null;
}
