import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang lich su nhap Excel (import_jobs) va khoa cong theo thang (attendance_locks)',
  up: [
    `CREATE TABLE import_jobs (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      import_type ENUM('employees','attendance','employee_allowances') NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      status ENUM('completed','partial','failed') NOT NULL DEFAULT 'completed',
      total_rows INT UNSIGNED NOT NULL DEFAULT 0,
      success_rows INT UNSIGNED NOT NULL DEFAULT 0,
      error_rows INT UNSIGNED NOT NULL DEFAULT 0,
      errors JSON NULL COMMENT 'Danh sach loi theo dong [{row, messages}]',
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_import_jobs_type (import_type, created_at),
      CONSTRAINT fk_import_jobs_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE attendance_locks (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      year SMALLINT UNSIGNED NOT NULL,
      month TINYINT UNSIGNED NOT NULL,
      note VARCHAR(255) NULL,
      locked_by INT UNSIGNED NULL,
      locked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_attendance_locks_month (year, month),
      CONSTRAINT fk_attendance_locks_user FOREIGN KEY (locked_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('imports.max_rows', '2000', 'number', 'general', 'Số dòng tối đa mỗi lần nhập Excel', 'Giới hạn để tránh quá tải khi nhập dữ liệu hàng loạt')`,
  ],
  down: [
    "DELETE FROM system_settings WHERE setting_key = 'imports.max_rows'",
    'DROP TABLE IF EXISTS attendance_locks',
    'DROP TABLE IF EXISTS import_jobs',
  ],
};

export default migration;
