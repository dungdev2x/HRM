import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang announcements (thong bao noi bo)',
  up: [
    `CREATE TABLE announcements (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      category ENUM('general','policy','event','holiday','urgent') NOT NULL DEFAULT 'general',
      priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
      department_id INT UNSIGNED NULL COMMENT 'NULL = gui toan cong ty',
      is_pinned TINYINT(1) NOT NULL DEFAULT 0,
      published_at DATETIME NULL COMMENT 'NULL = ban nhap',
      expires_at DATETIME NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_announcements_published (published_at),
      CONSTRAINT fk_announcements_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
      CONSTRAINT fk_announcements_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS announcements'],
};

export default migration;
