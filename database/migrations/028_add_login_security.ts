import { TABLE_OPTIONS, type Migration } from '../types';

const SETTINGS: [string, string, string, string, string | null][] = [
  ['security.max_login_attempts', '5', 'number', 'Số lần đăng nhập sai tối đa', 'Vượt quá sẽ tạm khóa tài khoản'],
  ['security.lockout_minutes', '15', 'number', 'Thời gian tạm khóa (phút)', 'Sau khi đăng nhập sai quá số lần cho phép'],
  ['security.password_min_length', '8', 'number', 'Độ dài mật khẩu tối thiểu', null],
  ['security.password_require_complexity', '1', 'boolean', 'Mật khẩu phải có chữ hoa, chữ thường và chữ số', null],
  [
    'security.require_2fa_roles',
    'admin,accountant',
    'string',
    'Vai trò bắt buộc xác thực 2 bước',
    'Mã vai trò cách nhau dấu phẩy; người dùng thuộc các vai trò này phải bật 2FA trước khi dùng hệ thống',
  ],
  ['security.session_hours', '12', 'number', 'Thời gian giữ phiên đăng nhập (giờ)', null],
];

const esc = (s: string | null): string => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);

const migration: Migration = {
  description: 'Bao mat dang nhap: khoa tai khoan, phien, xac thuc 2 buoc, dat lai mat khau, gioi han tan suat',
  up: [
    `ALTER TABLE users
      ADD COLUMN failed_login_count SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER last_login_at,
      ADD COLUMN locked_until DATETIME NULL AFTER failed_login_count,
      ADD COLUMN password_changed_at DATETIME NULL AFTER locked_until,
      ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Tang len de dang xuat moi thiet bi' AFTER password_changed_at,
      ADD COLUMN two_factor_secret VARCHAR(255) NULL COMMENT 'Khoa TOTP da ma hoa AES-256-GCM' AFTER session_version,
      ADD COLUMN two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER two_factor_secret,
      ADD COLUMN two_factor_recovery_codes JSON NULL COMMENT 'Mang sha256 cua ma khoi phuc chua dung' AFTER two_factor_enabled`,
    `CREATE TABLE password_reset_tokens (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      token_hash CHAR(64) NOT NULL COMMENT 'sha256 cua token gui qua email',
      expires_at DATETIME NOT NULL,
      used_at DATETIME NULL,
      created_ip VARCHAR(45) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_password_reset_token (token_hash),
      KEY idx_password_reset_user (user_id),
      CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE auth_rate_limits (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      bucket VARCHAR(191) NOT NULL COMMENT 'vd reset:email:a@b.c, reset:ip:1.2.3.4',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_auth_rate_limits (bucket, created_at)
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ${SETTINGS.map(([k, v, t, l, d]) => `(${esc(k)}, ${esc(v)}, ${esc(t)}, 'security', ${esc(l)}, ${esc(d)})`).join(',\n      ')}`,
  ],
  down: [
    `DELETE FROM system_settings WHERE setting_key IN (${SETTINGS.map(([k]) => esc(k)).join(',')})`,
    'DROP TABLE IF EXISTS auth_rate_limits',
    'DROP TABLE IF EXISTS password_reset_tokens',
    `ALTER TABLE users
      DROP COLUMN two_factor_recovery_codes,
      DROP COLUMN two_factor_enabled,
      DROP COLUMN two_factor_secret,
      DROP COLUMN session_version,
      DROP COLUMN password_changed_at,
      DROP COLUMN locked_until,
      DROP COLUMN failed_login_count`,
  ],
};

export default migration;
