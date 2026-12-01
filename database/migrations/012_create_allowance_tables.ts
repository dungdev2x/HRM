import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang loai phu cap va phu cap cua nhan vien',
  up: [
    `CREATE TABLE allowance_types (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      name VARCHAR(150) NOT NULL,
      is_taxable TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Tinh vao thu nhap chiu thue TNCN',
      tax_exempt_limit DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Muc mien thue toi da / thang (vd an trua)',
      is_insurable TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Tinh vao luong dong bao hiem',
      calculation_type ENUM('fixed','per_workday') NOT NULL DEFAULT 'fixed',
      default_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      description VARCHAR(255) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      UNIQUE KEY uq_allowance_types_code (code)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE employee_allowances (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      allowance_type_id INT UNSIGNED NOT NULL,
      amount DECIMAL(15,2) NOT NULL,
      effective_from DATE NOT NULL,
      effective_to DATE NULL,
      note VARCHAR(255) NULL,
      ${TIMESTAMPS},
      KEY idx_employee_allowances_employee (employee_id),
      CONSTRAINT fk_employee_allowances_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_employee_allowances_type FOREIGN KEY (allowance_type_id) REFERENCES allowance_types(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS employee_allowances', 'DROP TABLE IF EXISTS allowance_types'],
};

export default migration;
