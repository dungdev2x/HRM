import { TABLE_OPTIONS, type Migration } from '../types';

const migration: Migration = {
  description: 'Tao bang audit_logs (nhat ky thao tac he thong)',
  up: [
    `CREATE TABLE audit_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NULL,
      action VARCHAR(50) NOT NULL COMMENT 'create, update, delete, approve, login...',
      entity VARCHAR(80) NOT NULL COMMENT 'Ten doi tuong, vd: employee',
      entity_id INT UNSIGNED NULL,
      description VARCHAR(500) NULL,
      changes JSON NULL,
      ip_address VARCHAR(45) NULL,
      user_agent VARCHAR(500) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_audit_entity (entity, entity_id),
      KEY idx_audit_user (user_id, created_at),
      KEY idx_audit_created (created_at),
      CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
  ],
  down: ['DROP TABLE IF EXISTS audit_logs'],
};

export default migration;
