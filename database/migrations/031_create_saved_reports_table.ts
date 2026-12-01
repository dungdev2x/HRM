import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang saved_reports (bao cao tu tao + bo loc da luu)',
  up: [
    `CREATE TABLE saved_reports (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      description VARCHAR(500) NULL,
      dataset_key VARCHAR(60) NOT NULL COMMENT 'Ma bo du lieu trong src/lib/export/datasets',
      columns JSON NOT NULL COMMENT 'Danh sach cot theo thu tu hien thi',
      filters JSON NOT NULL COMMENT 'Gia tri bo loc da luu {ten: gia tri}',
      sort_column VARCHAR(60) NULL,
      sort_direction ENUM('asc','desc') NOT NULL DEFAULT 'asc',
      is_shared TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Chia se cho moi nguoi co quyen xem bo du lieu',
      owner_user_id INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_saved_reports_owner (owner_user_id),
      KEY idx_saved_reports_shared (is_shared),
      CONSTRAINT fk_saved_reports_owner FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS saved_reports'],
};

export default migration;
