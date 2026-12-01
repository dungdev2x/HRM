import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang holidays (ngay nghi le)',
  up: [
    `CREATE TABLE holidays (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      holiday_date DATE NOT NULL,
      is_paid TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Nghi huong luong',
      is_recurring TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Lap lai hang nam theo duong lich',
      description VARCHAR(255) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_holidays_date (holiday_date)
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS holidays'],
};

export default migration;
