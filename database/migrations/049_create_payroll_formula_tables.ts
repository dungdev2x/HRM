import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

/**
 * Engine cong thuc luong tu cau hinh:
 * - payroll_formula_versions: phien ban bo cong thuc, ap dung tu ngay effective_from
 * - payroll_formula_components: thanh phan luong (ma, loai, cong thuc, co chiu thue / dong BH)
 * - payslip_component_values: anh chup gia tri tung thanh phan tren moi phieu luong
 * - payroll_periods.formula_version_id: ky luong gan co dinh 1 phien ban (gan khi tinh luong lan dau)
 * - payslips.formula_version_id: phien ban da dung de tinh phieu luong
 *
 * Phien ban mac dinh duoc tao kem 4 thanh phan MAU o trang thai TAT, de so lieu luong hien co
 * khong thay doi cho toi khi bo phan nhan su chu dong bat.
 * Luu y TiDB: them cot va them khoa ngoai tren cot do tach thanh 2 lenh ALTER rieng.
 */
const SAMPLE_COMPONENTS: [code: string, name: string, kind: string, formula: string, taxable: number, insurable: number, order: number, description: string][] = [
  [
    'PC_THAM_NIEN',
    'Phụ cấp thâm niên (mẫu)',
    'earning',
    'ROUND(LUONG_CB * MIN(THAM_NIEN_NAM, 10) / 100 * TY_LE_CONG, -3)',
    1,
    1,
    10,
    'Mẫu: 1% lương cơ bản cho mỗi năm thâm niên, tối đa 10%, tính theo tỷ lệ ngày công, làm tròn đến nghìn đồng.',
  ],
  [
    'CHUYEN_CAN',
    'Thưởng chuyên cần (mẫu)',
    'earning',
    'IF(SO_LAN_DI_MUON = 0 AND NGAY_NGHI_KHONG_LUONG = 0 AND NGAY_CONG > 0, 500000, 0)',
    1,
    0,
    20,
    'Mẫu: thưởng 500.000 ₫ khi trong kỳ không đi muộn và không nghỉ không lương.',
  ],
  [
    'PHAT_DI_MUON',
    'Phạt đi muộn (mẫu)',
    'deduction',
    '// Từ lần đi muộn thứ 4 trở đi: 50.000 ₫/lần, tối đa 500.000 ₫\nIF(SO_LAN_DI_MUON > 3, MIN((SO_LAN_DI_MUON - 3) * 50000, 500000), 0)',
    0,
    0,
    30,
    'Mẫu: 3 lần đi muộn đầu tiên được miễn, từ lần thứ 4 trừ 50.000 ₫/lần, tối đa 500.000 ₫.',
  ],
  [
    'TY_LE_CONG',
    'Tỷ lệ ngày công (mẫu)',
    'info',
    'IF(CONG_CHUAN > 0, MIN(1, NGAY_HUONG_LUONG / CONG_CHUAN), 0)',
    0,
    0,
    40,
    'Mẫu: biến trung gian = ngày hưởng lương / công chuẩn (tối đa 1), dùng cho phụ cấp thâm niên.',
  ],
];

const q = (v: string): string => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

const migration: Migration = {
  description: 'Engine cong thuc luong: phien ban, thanh phan, gia tri tren phieu luong',
  up: [
    `CREATE TABLE payroll_formula_versions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      effective_from DATE NOT NULL COMMENT 'Ap dung cho ky luong co ngay cuoi ky >= ngay nay',
      note VARCHAR(500) NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_formula_versions_effective (effective_from),
      CONSTRAINT fk_formula_versions_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE payroll_formula_components (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      version_id INT UNSIGNED NOT NULL,
      code VARCHAR(40) NOT NULL COMMENT 'Ma IN HOA, dung lam ten bien trong cong thuc khac',
      name VARCHAR(150) NOT NULL,
      kind ENUM('earning', 'deduction', 'info') NOT NULL DEFAULT 'earning'
        COMMENT 'earning = cong vao thu nhap, deduction = tru vao thuc linh, info = chi hien thi',
      formula TEXT NOT NULL,
      is_taxable TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Thu nhap chiu thue TNCN (chi voi earning)',
      is_insurable TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Cong vao luong dong BHXH (chi voi earning)',
      sort_order INT NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      description VARCHAR(500) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_formula_components_version_code (version_id, code),
      KEY idx_formula_components_version_order (version_id, sort_order),
      CONSTRAINT fk_formula_components_version FOREIGN KEY (version_id) REFERENCES payroll_formula_versions(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE payslip_component_values (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      payslip_id INT UNSIGNED NOT NULL,
      component_code VARCHAR(40) NOT NULL,
      component_name VARCHAR(150) NOT NULL,
      kind ENUM('earning', 'deduction', 'info') NOT NULL,
      formula TEXT NOT NULL COMMENT 'Anh chup cong thuc tai thoi diem tinh',
      value DECIMAL(20,4) NOT NULL DEFAULT 0 COMMENT 'Gia tri cong thuc tra ve',
      amount DECIMAL(20,4) NOT NULL DEFAULT 0 COMMENT 'So tien ap vao phieu luong sau khi chuan hoa',
      sort_order INT NOT NULL DEFAULT 0,
      KEY idx_payslip_component_values_payslip (payslip_id, sort_order),
      CONSTRAINT fk_payslip_component_values_payslip FOREIGN KEY (payslip_id) REFERENCES payslips(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    "ALTER TABLE payroll_periods ADD COLUMN formula_version_id INT UNSIGNED NULL COMMENT 'Phien ban cong thuc luong gan voi ky'",
    `ALTER TABLE payroll_periods ADD CONSTRAINT fk_payroll_periods_formula_version
      FOREIGN KEY (formula_version_id) REFERENCES payroll_formula_versions(id) ON DELETE SET NULL`,
    "ALTER TABLE payslips ADD COLUMN formula_version_id INT UNSIGNED NULL COMMENT 'Phien ban cong thuc da dung'",
    `ALTER TABLE payslips ADD CONSTRAINT fk_payslips_formula_version
      FOREIGN KEY (formula_version_id) REFERENCES payroll_formula_versions(id) ON DELETE SET NULL`,
    `INSERT INTO payroll_formula_versions (name, effective_from, note)
      VALUES ('Phiên bản mặc định', '2020-01-01', 'Tạo tự động khi cài đặt. Các thành phần mẫu đang tắt — bật để áp dụng.')`,
    `INSERT INTO payroll_formula_components (version_id, code, name, kind, formula, is_taxable, is_insurable, sort_order, is_active, description)
      SELECT v.id, s.code, s.name, s.kind, s.formula, s.is_taxable, s.is_insurable, s.sort_order, 0, s.description
      FROM (SELECT MAX(id) AS id FROM payroll_formula_versions) v
      CROSS JOIN (
        ${SAMPLE_COMPONENTS.map(
          ([code, name, kind, formula, taxable, insurable, order, description], i) =>
            `SELECT ${q(code)}${i === 0 ? ' AS code' : ''}, ${q(name)}${i === 0 ? ' AS name' : ''}, ${q(kind)}${i === 0 ? ' AS kind' : ''}, ${q(formula)}${i === 0 ? ' AS formula' : ''}, ${taxable}${i === 0 ? ' AS is_taxable' : ''}, ${insurable}${i === 0 ? ' AS is_insurable' : ''}, ${order}${i === 0 ? ' AS sort_order' : ''}, ${q(description)}${i === 0 ? ' AS description' : ''}`,
        ).join('\n        UNION ALL ')}
      ) s`,
  ],
  down: [
    'ALTER TABLE payslips DROP FOREIGN KEY fk_payslips_formula_version',
    'ALTER TABLE payslips DROP COLUMN formula_version_id',
    'ALTER TABLE payroll_periods DROP FOREIGN KEY fk_payroll_periods_formula_version',
    'ALTER TABLE payroll_periods DROP COLUMN formula_version_id',
    'DROP TABLE IF EXISTS payslip_component_values',
    'DROP TABLE IF EXISTS payroll_formula_components',
    'DROP TABLE IF EXISTS payroll_formula_versions',
  ],
};

export default migration;
