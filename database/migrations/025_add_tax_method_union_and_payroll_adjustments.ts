import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

// TiDB khong cho AFTER tro toi cot them trong cung lenh ALTER -> cot moi noi tiep cuoi bang
const migration: Migration = {
  description: 'Them phuong phap tinh thue TNCN, doan vien cong doan cho nhan vien; bang dieu chinh luong thu cong',
  up: [
    `ALTER TABLE employees
      ADD COLUMN pit_method ENUM('progressive','flat_10','none') NOT NULL DEFAULT 'progressive'
        COMMENT 'progressive = luy tien (HDLD >= 3 thang); flat_10 = khau tru 10% (khong HD / HD < 3 thang); none = khong khau tru (co cam ket 08/CK-TNCN)'
        AFTER insurance_salary,
      ADD COLUMN is_union_member TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Doan vien cong doan (dong doan phi)'`,
    // Cong tac vien / thuc tap sinh truoc day khong co cot nay: mac dinh khau tru 10%
    `UPDATE employees SET pit_method = 'flat_10' WHERE employment_type IN ('contractor','intern')`,
    `ALTER TABLE payslips
      ADD COLUMN pit_method ENUM('progressive','flat_10','none') NOT NULL DEFAULT 'progressive' AFTER dependents_count,
      ADD COLUMN other_earnings DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Tong khoan cong them thu cong' AFTER bonus`,
    `CREATE TABLE payroll_adjustments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      payroll_period_id INT UNSIGNED NOT NULL,
      employee_id INT UNSIGNED NOT NULL,
      adjustment_type ENUM('earning','deduction') NOT NULL COMMENT 'earning = cong them, deduction = tru',
      name VARCHAR(150) NOT NULL,
      amount DECIMAL(15,2) NOT NULL,
      is_taxable TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Khoan cong them co tinh thue TNCN khong',
      note VARCHAR(255) NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_payroll_adjustments_period_employee (payroll_period_id, employee_id),
      CONSTRAINT fk_payroll_adjustments_period FOREIGN KEY (payroll_period_id) REFERENCES payroll_periods(id) ON DELETE CASCADE,
      CONSTRAINT fk_payroll_adjustments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_payroll_adjustments_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    // Cau hinh moi (bo qua neu da ton tai)
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('payroll.flat_tax_rate', '0.1', 'number', 'payroll', 'Thuế suất khấu trừ cố định', 'Áp dụng cho cá nhân không ký HĐLĐ hoặc HĐLĐ dưới 3 tháng (mặc định 10%)'),
      ('payroll.flat_tax_threshold', '2000000', 'number', 'payroll', 'Ngưỡng khấu trừ 10% (VNĐ/lần chi trả)', 'Tổng thu nhập từ mức này trở lên mới khấu trừ thuế 10%'),
      ('payroll.union_fee_cap_multiplier', '0.1', 'number', 'payroll', 'Trần đoàn phí (hệ số × lương cơ sở)', 'Đoàn phí tối đa = hệ số × lương cơ sở (mặc định 10%)')`,
    // Doan phi truoc day = 0 vi chua phan biet doan vien; nay ap dung 1% cho doan vien
    `UPDATE system_settings SET setting_value = '0.01' WHERE setting_key = 'payroll.union_fee_rate' AND setting_value IN ('0', '0.0')`,
  ],
  down: [
    `DELETE FROM system_settings WHERE setting_key IN ('payroll.flat_tax_rate','payroll.flat_tax_threshold','payroll.union_fee_cap_multiplier')`,
    'DROP TABLE IF EXISTS payroll_adjustments',
    'ALTER TABLE payslips DROP COLUMN other_earnings, DROP COLUMN pit_method',
    'ALTER TABLE employees DROP COLUMN is_union_member, DROP COLUMN pit_method',
  ],
};

export default migration;
