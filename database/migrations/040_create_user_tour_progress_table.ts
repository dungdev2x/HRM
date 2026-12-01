import { TABLE_OPTIONS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang user_tour_progress (tien do xem tour huong dan cua tung nguoi dung)',
  up: [
    `CREATE TABLE user_tour_progress (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      tour_key VARCHAR(80) NOT NULL,
      status ENUM('completed','dismissed') NOT NULL,
      role_code VARCHAR(50) NULL COMMENT 'Vai tro tai thoi diem xem (de goi y lai khi doi vai tro)',
      last_step SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_tour (user_id, tour_key),
      CONSTRAINT fk_user_tour_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS user_tour_progress'],
};

export default migration;
