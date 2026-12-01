import { TABLE_OPTIONS, type Migration } from '../types';

const migration: Migration = {
  description: 'Thong bao day (Web Push): bang push_subscriptions va cot notifications.pushed_at',
  up: [
    `CREATE TABLE push_subscriptions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      endpoint VARCHAR(700) NOT NULL,
      p256dh VARCHAR(255) NOT NULL,
      auth VARCHAR(255) NOT NULL,
      user_agent VARCHAR(500) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_success_at DATETIME NULL,
      failed_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      UNIQUE KEY uq_push_endpoint (endpoint(500)),
      KEY idx_push_user (user_id),
      CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    // TiDB: them cot va chi muc tren cot do phai la 2 lenh ALTER rieng
    `ALTER TABLE notifications ADD COLUMN pushed_at DATETIME NULL COMMENT 'Da gui thong bao day (hoac bo qua)' AFTER read_at`,
    `ALTER TABLE notifications ADD KEY idx_notifications_push (pushed_at, created_at)`,
  ],
  down: [
    'ALTER TABLE notifications DROP KEY idx_notifications_push, DROP COLUMN pushed_at',
    'DROP TABLE IF EXISTS push_subscriptions',
  ],
};

export default migration;
