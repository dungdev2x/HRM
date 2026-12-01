import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Thang bang luong (ngach / bac), lien ket nhan vien; danh dau gui email phieu luong; cau hinh mau file ngan hang',
  up: [
    `CREATE TABLE salary_grades (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL COMMENT 'Ma ngach luong, vd CV (chuyen vien)',
      name VARCHAR(150) NOT NULL COMMENT 'Ten ngach',
      step TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Bac luong trong ngach',
      position_id INT UNSIGNED NULL COMMENT 'Chuc vu ap dung (tuy chon)',
      coefficient DECIMAL(5,2) NULL COMMENT 'He so luong (tuy chon)',
      base_amount DECIMAL(15,2) NOT NULL COMMENT 'Muc luong co ban cua bac',
      effective_from DATE NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      description VARCHAR(255) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_salary_grades_code_step (code, step),
      KEY idx_salary_grades_position (position_id),
      CONSTRAINT fk_salary_grades_position FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    // TiDB: them cot va khoa ngoai tren cot do phai la 2 lenh ALTER rieng
    `ALTER TABLE employees ADD COLUMN salary_grade_id INT UNSIGNED NULL COMMENT 'Bac luong dang huong' AFTER insurance_salary`,
    `ALTER TABLE employees ADD CONSTRAINT fk_employees_salary_grade FOREIGN KEY (salary_grade_id) REFERENCES salary_grades(id) ON DELETE SET NULL`,
    `ALTER TABLE payslips ADD COLUMN email_sent_at DATETIME NULL COMMENT 'Lan gui phieu luong qua email gan nhat' AFTER note`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('payroll.bank_file_format', 'generic', 'string', 'payroll', 'Mẫu file chuyển khoản lương mặc định',
       'generic | vcb | tcb | bidv. Mẫu cột chỉ mang tính tham khảo, cần đối chiếu với mẫu của ngân hàng trước khi dùng.')`,
  ],
  down: [
    "DELETE FROM system_settings WHERE setting_key = 'payroll.bank_file_format'",
    'ALTER TABLE payslips DROP COLUMN email_sent_at',
    'ALTER TABLE employees DROP FOREIGN KEY fk_employees_salary_grade',
    'ALTER TABLE employees DROP COLUMN salary_grade_id',
    'DROP TABLE IF EXISTS salary_grades',
  ],
};

export default migration;
