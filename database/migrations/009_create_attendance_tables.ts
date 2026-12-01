import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang cham cong va don giai trinh cham cong',
  up: [
    `CREATE TABLE attendance_records (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      work_date DATE NOT NULL,
      shift_id INT UNSIGNED NULL,
      check_in_at DATETIME NULL,
      check_out_at DATETIME NULL,
      check_in_method ENUM('web','machine','mobile','manual') NOT NULL DEFAULT 'web',
      check_in_ip VARCHAR(45) NULL,
      check_out_ip VARCHAR(45) NULL,
      late_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      early_leave_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      worked_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      work_day_value DECIMAL(3,2) NOT NULL DEFAULT 0 COMMENT 'So cong: 1 = du cong, 0.5 = nua cong',
      status ENUM('present','late','early_leave','absent','on_leave','holiday','business_trip') NOT NULL DEFAULT 'present',
      note VARCHAR(255) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_attendance_employee_date (employee_id, work_date),
      KEY idx_attendance_date (work_date),
      CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_attendance_shift FOREIGN KEY (shift_id) REFERENCES work_shifts(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE attendance_adjustments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      work_date DATE NOT NULL,
      requested_check_in DATETIME NULL,
      requested_check_out DATETIME NULL,
      reason VARCHAR(500) NOT NULL,
      status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
      approver_id INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      reject_reason VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_adjustments_employee (employee_id, work_date),
      KEY idx_adjustments_status (status),
      CONSTRAINT fk_adjustments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_adjustments_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS attendance_adjustments', 'DROP TABLE IF EXISTS attendance_records'],
};

export default migration;
