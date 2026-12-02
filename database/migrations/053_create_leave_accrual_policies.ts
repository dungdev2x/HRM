import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

/**
 * Chinh sach phep nam theo luat (BLLD 2019 Dieu 113-114, ND 145/2020 Dieu 65-66):
 * - leave_accrual_policies: tham so tinh phep theo loai phep, co phien ban theo nam hieu luc
 * - leave_service_adjustments: dieu chinh tham nien (thang) cho tung nhan vien
 * - leave_balances: them cot luu ket qua tinh (phep ca nam, chinh sach da ap dung, han va phan het han
 *   cua phep chuyen sang, canh bao so du am)
 *
 * TiDB: them cot va KEY/FK o cac cau ALTER rieng.
 */
const migration: Migration = {
  description: 'Chinh sach phep nam theo luat: bang chinh sach, dieu chinh tham nien, cot ket qua tren leave_balances',
  up: [
    `CREATE TABLE leave_accrual_policies (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      leave_type_id INT UNSIGNED NOT NULL,
      effective_year SMALLINT UNSIGNED NOT NULL COMMENT 'Ap dung tu nam nay den khi co phien ban moi hon',
      name VARCHAR(150) NOT NULL,
      base_days DECIMAL(4,1) NOT NULL DEFAULT 12 COMMENT '12 | 14 | 16 theo khoan 1 Dieu 113 BLLD 2019',
      accrual_method ENUM('upfront','monthly') NOT NULL DEFAULT 'upfront',
      accrual_timing ENUM('month_start','month_end') NOT NULL DEFAULT 'month_end',
      seniority_enabled TINYINT(1) NOT NULL DEFAULT 1,
      seniority_step_years TINYINT UNSIGNED NOT NULL DEFAULT 5,
      seniority_bonus_days DECIMAL(3,1) NOT NULL DEFAULT 1,
      seniority_basis ENUM('year_start','anniversary') NOT NULL DEFAULT 'anniversary',
      proration_enabled TINYINT(1) NOT NULL DEFAULT 1,
      month_count_rule ENUM('half_workdays','min_days','full_month') NOT NULL DEFAULT 'half_workdays',
      month_min_days TINYINT UNSIGNED NOT NULL DEFAULT 15,
      probation_accrues TINYINT(1) NOT NULL DEFAULT 1,
      probation_usable TINYINT(1) NOT NULL DEFAULT 0,
      rounding ENUM('none','half','whole') NOT NULL DEFAULT 'whole',
      carry_over_enabled TINYINT(1) NOT NULL DEFAULT 1,
      carry_over_max_days DECIMAL(4,1) NOT NULL DEFAULT 5,
      carry_over_expiry_month TINYINT UNSIGNED NULL DEFAULT 3,
      carry_over_expiry_day TINYINT UNSIGNED NULL DEFAULT 31,
      unpaid_reduces_service TINYINT(1) NOT NULL DEFAULT 1,
      unpaid_grace_days DECIMAL(4,1) NOT NULL DEFAULT 22 COMMENT 'Nghi khong luong cong don/nam van tinh la thoi gian lam viec',
      allow_negative TINYINT(1) NOT NULL DEFAULT 0,
      max_negative_days DECIMAL(4,1) NOT NULL DEFAULT 0,
      notes VARCHAR(500) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by INT UNSIGNED NULL,
      updated_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_leave_accrual_policies (leave_type_id, effective_year),
      CONSTRAINT fk_leave_accrual_policies_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE CASCADE,
      CONSTRAINT fk_leave_accrual_policies_created FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_leave_accrual_policies_updated FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE leave_service_adjustments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      months SMALLINT NOT NULL COMMENT 'So thang cong (+) hoac tru (-) vao tham nien',
      reason VARCHAR(255) NOT NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_leave_service_adjustments_employee (employee_id),
      CONSTRAINT fk_leave_service_adjustments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_leave_service_adjustments_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `ALTER TABLE leave_balances
      ADD COLUMN annual_entitlement_days DECIMAL(5,1) NULL COMMENT 'Phep ca nam theo chinh sach (entitled_days = phan da tich luy)',
      ADD COLUMN accrual_policy_id INT UNSIGNED NULL,
      ADD COLUMN accrual_calculated_at DATETIME NULL,
      ADD COLUMN carry_over_expires_on DATE NULL,
      ADD COLUMN carry_over_expired_days DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT 'Phep chuyen sang da huy do het han (da tru khoi carried_over_days)',
      ADD COLUMN carry_over_processed_at DATETIME NULL,
      ADD COLUMN balance_flag VARCHAR(255) NULL COMMENT 'Canh bao can HR xem xet, vd so du am'`,
    'ALTER TABLE leave_balances ADD KEY idx_leave_balances_policy (accrual_policy_id)',
    'ALTER TABLE leave_balances ADD KEY idx_leave_balances_carry_expiry (carry_over_expires_on)',
    `ALTER TABLE leave_balances ADD CONSTRAINT fk_leave_balances_policy
      FOREIGN KEY (accrual_policy_id) REFERENCES leave_accrual_policies(id) ON DELETE SET NULL`,
  ],
  down: [
    'ALTER TABLE leave_balances DROP FOREIGN KEY fk_leave_balances_policy',
    'ALTER TABLE leave_balances DROP INDEX idx_leave_balances_carry_expiry',
    'ALTER TABLE leave_balances DROP INDEX idx_leave_balances_policy',
    `ALTER TABLE leave_balances
      DROP COLUMN balance_flag,
      DROP COLUMN carry_over_processed_at,
      DROP COLUMN carry_over_expired_days,
      DROP COLUMN carry_over_expires_on,
      DROP COLUMN accrual_calculated_at,
      DROP COLUMN accrual_policy_id,
      DROP COLUMN annual_entitlement_days`,
    'DROP TABLE IF EXISTS leave_service_adjustments',
    'DROP TABLE IF EXISTS leave_accrual_policies',
  ],
};

export default migration;
