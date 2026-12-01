import { TABLE_OPTIONS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang diem thuong (points_ledger), danh muc qua (reward_items) va doi qua (reward_redemptions)',
  up: [
    `CREATE TABLE points_ledger (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      points INT NOT NULL COMMENT 'Duong = cong, am = tru',
      reason VARCHAR(255) NOT NULL,
      source_type ENUM('attendance_on_time','attendance_streak','kudos_received','training_completed','employee_of_month','manual','redemption','redemption_refund') NOT NULL,
      source_key VARCHAR(100) NOT NULL COMMENT 'Khoa chong cong trung (idempotent)',
      created_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_points_source (employee_id, source_type, source_key),
      KEY idx_points_employee (employee_id, created_at),
      KEY idx_points_created (created_at),
      CONSTRAINT fk_points_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_points_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE reward_items (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      description VARCHAR(500) NULL,
      image_url VARCHAR(500) NULL,
      points_cost INT UNSIGNED NOT NULL,
      stock INT UNSIGNED NULL COMMENT 'NULL = khong gioi han',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      sort_order SMALLINT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE reward_redemptions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      reward_item_id INT UNSIGNED NOT NULL,
      points_cost INT UNSIGNED NOT NULL,
      status ENUM('pending','approved','delivered','rejected','cancelled') NOT NULL DEFAULT 'pending',
      note VARCHAR(500) NULL,
      handled_by INT UNSIGNED NULL,
      handled_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_redemptions_status (status, created_at),
      KEY idx_redemptions_employee (employee_id),
      CONSTRAINT fk_redemptions_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_redemptions_item FOREIGN KEY (reward_item_id) REFERENCES reward_items(id),
      CONSTRAINT fk_redemptions_handler FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('points.on_time_day', '2', 'number', 'points', 'Điểm mỗi ngày đi làm đúng giờ', NULL),
      ('points.streak_bonus_days', '20', 'number', 'points', 'Số ngày đúng giờ liên tiếp để nhận thưởng chuỗi', NULL),
      ('points.streak_bonus', '50', 'number', 'points', 'Điểm thưởng khi đạt chuỗi ngày đúng giờ', NULL),
      ('points.kudos_received', '10', 'number', 'points', 'Điểm mỗi lời ghi nhận nhận được', NULL),
      ('points.training_completed', '30', 'number', 'points', 'Điểm khi hoàn thành một khóa đào tạo', NULL),
      ('points.employee_of_month', '500', 'number', 'points', 'Điểm thưởng nhân viên của tháng', NULL),
      ('points.sync_from', '', 'string', 'points', 'Tính điểm tự động từ ngày (để trống = từ đầu năm)', 'Định dạng YYYY-MM-DD')`,
  ],
  down: [
    "DELETE FROM system_settings WHERE group_name = 'points'",
    'DROP TABLE IF EXISTS reward_redemptions',
    'DROP TABLE IF EXISTS reward_items',
    'DROP TABLE IF EXISTS points_ledger',
  ],
};

export default migration;
