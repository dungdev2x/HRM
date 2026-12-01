import { TABLE_OPTIONS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang notifications (thong bao ca nhan trong he thong)',
  up: [
    `CREATE TABLE notifications (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      message VARCHAR(1000) NULL,
      link VARCHAR(500) NULL,
      notification_type ENUM('info','success','warning','approval') NOT NULL DEFAULT 'info',
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      read_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_notifications_user (user_id, is_read, created_at),
      CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS notifications'],
};

export default migration;
