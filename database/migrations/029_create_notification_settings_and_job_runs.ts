import { TABLE_OPTIONS, type Migration } from '../types';

const SETTINGS: [string, string, string, string, string | null][] = [
  ['jobs.enabled', '1', 'boolean', 'Bật tác vụ tự động', 'Tắt để dừng bộ lập lịch trong tiến trình máy chủ (vẫn chạy tay được)'],
  ['jobs.contract_expiry_notice_days', '30', 'number', 'Nhắc hợp đồng sắp hết hạn trước (ngày)', 'Nhắc thêm một lần khi còn 7 ngày'],
  ['jobs.probation_notice_days', '15', 'number', 'Nhắc thử việc sắp kết thúc trước (ngày)', 'Nhắc thêm một lần khi còn 3 ngày'],
  ['jobs.cleanup_days', '180', 'number', 'Xóa thông báo đã đọc / email đã gửi sau (ngày)', null],
];

const esc = (s: string | null): string => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);

const migration: Migration = {
  description: 'Cai dat thong bao email theo nguoi dung va lich su tac vu tu dong',
  up: [
    `CREATE TABLE user_notification_settings (
      user_id INT UNSIGNED NOT NULL PRIMARY KEY,
      email_enabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Nhan thong bao qua email',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_user_notification_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE scheduled_job_runs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      job_key VARCHAR(100) NOT NULL,
      trigger_type ENUM('schedule','manual','baseline') NOT NULL DEFAULT 'schedule'
        COMMENT 'baseline = moc khoi tao lich, khong chay that',
      triggered_by INT UNSIGNED NULL,
      status ENUM('running','success','failed','skipped') NOT NULL DEFAULT 'running',
      items_processed INT UNSIGNED NOT NULL DEFAULT 0,
      message VARCHAR(1000) NULL,
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at DATETIME NULL,
      KEY idx_job_runs_key (job_key, started_at),
      CONSTRAINT fk_job_runs_user FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ${SETTINGS.map(([k, v, t, l, d]) => `(${esc(k)}, ${esc(v)}, ${esc(t)}, 'jobs', ${esc(l)}, ${esc(d)})`).join(',\n      ')}`,
  ],
  down: [
    `DELETE FROM system_settings WHERE setting_key IN (${SETTINGS.map(([k]) => esc(k)).join(',')})`,
    'DROP TABLE IF EXISTS scheduled_job_runs',
    'DROP TABLE IF EXISTS user_notification_settings',
  ],
};

export default migration;
