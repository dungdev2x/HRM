import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang users (tai khoan dang nhap + vai tro)',
  up: [
    `CREATE TABLE users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(191) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      role ENUM('admin','hr','accountant','manager','employee') NOT NULL DEFAULT 'employee',
      employee_id INT UNSIGNED NULL COMMENT 'Lien ket ho so nhan vien (FK tao o migration 004)',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      last_login_at DATETIME NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_users_email (email),
      KEY idx_users_role (role)
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS users'],
};

export default migration;
