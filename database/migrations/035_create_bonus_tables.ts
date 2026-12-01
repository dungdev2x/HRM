import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Dot thuong (thang 13, KPI, hoa hong) va chi tiet thuong tung nhan vien',
  up: [
    `CREATE TABLE bonus_batches (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      bonus_type ENUM('thirteenth_month','kpi','commission','other') NOT NULL,
      year SMALLINT UNSIGNED NOT NULL,
      payroll_period_id INT UNSIGNED NULL COMMENT 'Chi tra cung ky luong nao',
      status ENUM('draft','approved','paid') NOT NULL DEFAULT 'draft',
      params JSON NULL COMMENT 'Tham so tinh (so thang toi thieu, ky danh gia, muc thuong muc tieu...)',
      note VARCHAR(255) NULL,
      approved_by INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_bonus_batches_period (payroll_period_id),
      CONSTRAINT fk_bonus_batches_period FOREIGN KEY (payroll_period_id) REFERENCES payroll_periods(id) ON DELETE SET NULL,
      CONSTRAINT fk_bonus_batches_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_bonus_batches_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE bonus_items (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      bonus_batch_id INT UNSIGNED NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      base_amount DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Co so tinh (luong co ban / muc thuong muc tieu)',
      factor DECIMAL(8,4) NOT NULL DEFAULT 1 COMMENT 'He so (ty le thang lam viec / muc dat KPI)',
      amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      is_taxable TINYINT(1) NOT NULL DEFAULT 1,
      note VARCHAR(255) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_bonus_items_batch_employee (bonus_batch_id, employee_id),
      CONSTRAINT fk_bonus_items_batch FOREIGN KEY (bonus_batch_id) REFERENCES bonus_batches(id) ON DELETE CASCADE,
      CONSTRAINT fk_bonus_items_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS bonus_items', 'DROP TABLE IF EXISTS bonus_batches'],
};

export default migration;
