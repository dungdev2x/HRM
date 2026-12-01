import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang resignation_requests (don xin nghi viec / offboarding)',
  up: [
    `CREATE TABLE resignation_requests (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      submitted_date DATE NOT NULL,
      expected_last_day DATE NOT NULL,
      approved_last_day DATE NULL,
      reason TEXT NOT NULL,
      handover_to INT UNSIGNED NULL,
      handover_note TEXT NULL,
      assets_returned TINYINT(1) NOT NULL DEFAULT 0,
      final_settlement_done TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Da quyet toan luong/phep',
      status ENUM('pending','approved','rejected','cancelled','completed') NOT NULL DEFAULT 'pending',
      approver_id INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      reject_reason VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_resignations_employee (employee_id),
      KEY idx_resignations_status (status),
      CONSTRAINT fk_resignations_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_resignations_handover FOREIGN KEY (handover_to) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_resignations_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS resignation_requests'],
};

export default migration;
