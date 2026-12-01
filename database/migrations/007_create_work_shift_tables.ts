import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang ca lam viec va phan ca',
  up: [
    `CREATE TABLE work_shifts (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      name VARCHAR(100) NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      break_start TIME NULL,
      break_end TIME NULL,
      work_hours DECIMAL(4,2) NOT NULL DEFAULT 8 COMMENT 'So gio cong chuan cua ca',
      late_grace_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 5 COMMENT 'So phut cho phep di muon',
      early_grace_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 5 COMMENT 'So phut cho phep ve som',
      is_night_shift TINYINT(1) NOT NULL DEFAULT 0,
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      UNIQUE KEY uq_work_shifts_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE shift_assignments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      shift_id INT UNSIGNED NOT NULL,
      effective_from DATE NOT NULL,
      effective_to DATE NULL,
      weekdays VARCHAR(20) NOT NULL DEFAULT '1,2,3,4,5' COMMENT 'Cac thu ap dung: 1=Thu 2 ... 7=Chu nhat',
      note VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_shift_assignments_employee (employee_id, effective_from),
      CONSTRAINT fk_shift_assignments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_shift_assignments_shift FOREIGN KEY (shift_id) REFERENCES work_shifts(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS shift_assignments', 'DROP TABLE IF EXISTS work_shifts'],
};

export default migration;
