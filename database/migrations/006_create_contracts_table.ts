import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang contracts (hop dong lao dong)',
  up: [
    `CREATE TABLE contracts (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      contract_no VARCHAR(50) NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      contract_type ENUM('probation','fixed_term','indefinite','seasonal','internship','service') NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NULL COMMENT 'NULL = khong xac dinh thoi han',
      signed_date DATE NULL,
      base_salary DECIMAL(15,2) NOT NULL DEFAULT 0,
      insurance_salary DECIMAL(15,2) NULL,
      salary_rate DECIMAL(5,2) NOT NULL DEFAULT 100 COMMENT 'Ty le huong luong (%), vd thu viec 85%',
      working_hours_per_week DECIMAL(5,2) NOT NULL DEFAULT 40,
      job_description TEXT NULL,
      status ENUM('draft','active','expired','terminated') NOT NULL DEFAULT 'draft',
      terminated_date DATE NULL,
      termination_reason VARCHAR(255) NULL,
      file_url VARCHAR(500) NULL,
      signed_by INT UNSIGNED NULL COMMENT 'Nguoi dai dien cong ty ky',
      notes TEXT NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_contracts_no (contract_no),
      KEY idx_contracts_employee (employee_id),
      KEY idx_contracts_status_end (status, end_date),
      CONSTRAINT fk_contracts_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_contracts_signer FOREIGN KEY (signed_by) REFERENCES employees(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS contracts'],
};

export default migration;
