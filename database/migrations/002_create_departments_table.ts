import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang departments (phong ban, ho tro cay phan cap)',
  up: [
    `CREATE TABLE departments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(30) NOT NULL,
      name VARCHAR(150) NOT NULL,
      parent_id INT UNSIGNED NULL,
      manager_id INT UNSIGNED NULL COMMENT 'Truong phong (FK tao o migration 004)',
      phone VARCHAR(30) NULL,
      email VARCHAR(191) NULL,
      location VARCHAR(255) NULL,
      description TEXT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      UNIQUE KEY uq_departments_code (code),
      KEY idx_departments_parent (parent_id),
      CONSTRAINT fk_departments_parent FOREIGN KEY (parent_id) REFERENCES departments(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS departments'],
};

export default migration;
