import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang overtime_requests (dang ky lam them gio)',
  up: [
    `CREATE TABLE overtime_requests (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      work_date DATE NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      hours DECIMAL(5,2) NOT NULL,
      overtime_type ENUM('weekday','weekend','holiday','night') NOT NULL DEFAULT 'weekday',
      rate_multiplier DECIMAL(4,2) NOT NULL DEFAULT 1.50 COMMENT 'He so: 1.5 ngay thuong, 2.0 cuoi tuan, 3.0 ngay le',
      reason VARCHAR(500) NOT NULL,
      status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
      approver_id INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      reject_reason VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_overtime_employee (employee_id, work_date),
      KEY idx_overtime_status (status),
      CONSTRAINT fk_overtime_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_overtime_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS overtime_requests'],
};

export default migration;
