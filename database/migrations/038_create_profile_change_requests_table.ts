import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang profile_change_requests (nhan vien de nghi cap nhat thong tin ho so)',
  up: [
    `CREATE TABLE profile_change_requests (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      changes JSON NOT NULL COMMENT '{ field: { old, new } } cac truong thong tin ca nhan',
      dependents_changes JSON NULL COMMENT '[{ action: add|remove, dependent_id?, data? }]',
      attachment_url VARCHAR(500) NULL COMMENT 'Giay to chung minh (vd so tai khoan, giay khai sinh)',
      reason VARCHAR(500) NULL,
      status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
      applied_fields JSON NULL COMMENT 'Cac truong duoc duyet ap dung (duyet tung phan)',
      reviewer_user_id INT UNSIGNED NULL,
      reviewed_at DATETIME NULL,
      review_note VARCHAR(500) NULL,
      ${TIMESTAMPS},
      KEY idx_profile_requests_employee (employee_id, status),
      KEY idx_profile_requests_status (status),
      CONSTRAINT fk_profile_requests_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_profile_requests_reviewer FOREIGN KEY (reviewer_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS profile_change_requests'],
};

export default migration;
