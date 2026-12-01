import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang system_settings (cau hinh he thong: cong ty, bao hiem, thue TNCN...)',
  up: [
    `CREATE TABLE system_settings (
      setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
      setting_value TEXT NOT NULL,
      value_type ENUM('string','number','boolean','json') NOT NULL DEFAULT 'string',
      group_name VARCHAR(50) NOT NULL DEFAULT 'general',
      label VARCHAR(255) NOT NULL,
      description VARCHAR(500) NULL,
      ${TIMESTAMPS},
      KEY idx_settings_group (group_name)
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS system_settings'],
};

export default migration;
