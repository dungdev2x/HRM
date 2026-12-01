import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang positions (chuc vu / vi tri cong viec)',
  up: [
    `CREATE TABLE positions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      name VARCHAR(150) NOT NULL,
      department_id INT UNSIGNED NULL,
      level TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Cap bac: 1 = nhan vien ... 6 = giam doc',
      min_salary DECIMAL(15,2) NULL,
      max_salary DECIMAL(15,2) NULL,
      description TEXT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      UNIQUE KEY uq_positions_code (code),
      KEY idx_positions_department (department_id),
      CONSTRAINT fk_positions_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS positions'],
};

export default migration;
