import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang loai nghi phep, quy phep va don nghi phep',
  up: [
    `CREATE TABLE leave_types (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      name VARCHAR(100) NOT NULL,
      days_per_year DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT '0 = khong gioi han / khong tinh quy',
      is_paid TINYINT(1) NOT NULL DEFAULT 1,
      requires_attachment TINYINT(1) NOT NULL DEFAULT 0,
      allow_carry_over TINYINT(1) NOT NULL DEFAULT 0,
      max_carry_over_days DECIMAL(5,1) NOT NULL DEFAULT 0,
      color VARCHAR(20) NULL,
      description VARCHAR(255) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      UNIQUE KEY uq_leave_types_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE leave_balances (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      leave_type_id INT UNSIGNED NOT NULL,
      year SMALLINT UNSIGNED NOT NULL,
      entitled_days DECIMAL(5,1) NOT NULL DEFAULT 0,
      carried_over_days DECIMAL(5,1) NOT NULL DEFAULT 0,
      adjustment_days DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT 'Dieu chinh tang/giam thu cong',
      used_days DECIMAL(5,1) NOT NULL DEFAULT 0,
      ${TIMESTAMPS},
      UNIQUE KEY uq_leave_balances (employee_id, leave_type_id, year),
      CONSTRAINT fk_leave_balances_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_leave_balances_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE leave_requests (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      leave_type_id INT UNSIGNED NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      start_session ENUM('full','morning','afternoon') NOT NULL DEFAULT 'full',
      end_session ENUM('full','morning','afternoon') NOT NULL DEFAULT 'full',
      total_days DECIMAL(5,1) NOT NULL,
      reason VARCHAR(500) NOT NULL,
      attachment_url VARCHAR(500) NULL,
      handover_to INT UNSIGNED NULL COMMENT 'Nguoi nhan ban giao cong viec',
      status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
      approver_id INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      reject_reason VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_leave_requests_employee (employee_id, start_date),
      KEY idx_leave_requests_status (status),
      CONSTRAINT fk_leave_requests_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_leave_requests_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id),
      CONSTRAINT fk_leave_requests_handover FOREIGN KEY (handover_to) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_leave_requests_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: [
    'DROP TABLE IF EXISTS leave_requests',
    'DROP TABLE IF EXISTS leave_balances',
    'DROP TABLE IF EXISTS leave_types',
  ],
};

export default migration;
