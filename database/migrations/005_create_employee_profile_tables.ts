import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang nguoi phu thuoc, tai lieu ho so, qua trinh cong tac',
  up: [
    `CREATE TABLE employee_dependents (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      relationship ENUM('child','spouse','parent','sibling','other') NOT NULL,
      date_of_birth DATE NULL,
      national_id VARCHAR(20) NULL,
      tax_code VARCHAR(20) NULL,
      is_tax_dependent TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Dang ky giam tru gia canh',
      deduction_from DATE NULL,
      deduction_to DATE NULL,
      ${TIMESTAMPS},
      KEY idx_dependents_employee (employee_id),
      CONSTRAINT fk_dependents_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE employee_documents (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      document_type ENUM('cv','degree','certificate','id_card','health_check','decision','other') NOT NULL DEFAULT 'other',
      file_url VARCHAR(500) NOT NULL,
      issued_date DATE NULL,
      expiry_date DATE NULL,
      note VARCHAR(255) NULL,
      uploaded_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_documents_employee (employee_id),
      CONSTRAINT fk_documents_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_documents_uploader FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE employee_job_histories (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      change_type ENUM('hire','promotion','transfer','salary_change','demotion','termination','other') NOT NULL,
      effective_date DATE NOT NULL,
      decision_no VARCHAR(50) NULL,
      from_department_id INT UNSIGNED NULL,
      to_department_id INT UNSIGNED NULL,
      from_position_id INT UNSIGNED NULL,
      to_position_id INT UNSIGNED NULL,
      old_salary DECIMAL(15,2) NULL,
      new_salary DECIMAL(15,2) NULL,
      note VARCHAR(500) NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_job_histories_employee (employee_id, effective_date),
      CONSTRAINT fk_job_histories_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_job_histories_from_dept FOREIGN KEY (from_department_id) REFERENCES departments(id) ON DELETE SET NULL,
      CONSTRAINT fk_job_histories_to_dept FOREIGN KEY (to_department_id) REFERENCES departments(id) ON DELETE SET NULL,
      CONSTRAINT fk_job_histories_from_pos FOREIGN KEY (from_position_id) REFERENCES positions(id) ON DELETE SET NULL,
      CONSTRAINT fk_job_histories_to_pos FOREIGN KEY (to_position_id) REFERENCES positions(id) ON DELETE SET NULL,
      CONSTRAINT fk_job_histories_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: [
    'DROP TABLE IF EXISTS employee_job_histories',
    'DROP TABLE IF EXISTS employee_documents',
    'DROP TABLE IF EXISTS employee_dependents',
  ],
};

export default migration;
