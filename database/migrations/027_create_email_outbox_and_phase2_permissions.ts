import { defaultPermissionsFor, DEFAULT_ACCESS_MATRIX, MODULE_DEFINITIONS, PHASE2_MODULES } from '../../src/lib/permissions';
import { TABLE_OPTIONS, type Migration } from '../types';

const SYSTEM_ROLES = ['admin', 'hr', 'accountant', 'manager', 'employee'];

/** Quyen mac dinh cua cac module moi cho vai tro he thong (+ quyen manage bao cao moi) */
function permissionInserts(): string[] {
  const out: string[] = [];
  for (const role of SYSTEM_ROLES) {
    const keys = defaultPermissionsFor(role).filter((k) => {
      const [m, a] = k.split(':');
      return (PHASE2_MODULES as readonly string[]).includes(m) || (m === 'reports' && a === 'manage');
    });
    if (keys.length === 0) continue;
    const values = keys.map((k) => {
      const [m, a] = k.split(':');
      return `((SELECT id FROM roles WHERE code = '${role}'), '${m}', '${a}')`;
    });
    out.push(`INSERT IGNORE INTO role_permissions (role_id, module, action) VALUES ${values.join(',\n')}`);
  }
  return out;
}

// Tham chieu de TypeScript giu import (dam bao ma tran mac dinh dong bo voi dinh nghia module)
void DEFAULT_ACCESS_MATRIX;
void MODULE_DEFINITIONS;

const migration: Migration = {
  description: 'Hang doi email (email_outbox) va quyen mac dinh cho cac module dot 2',
  up: [
    `CREATE TABLE email_outbox (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      to_email VARCHAR(191) NOT NULL,
      to_name VARCHAR(150) NULL,
      subject VARCHAR(255) NOT NULL,
      html MEDIUMTEXT NOT NULL,
      text_body MEDIUMTEXT NULL,
      category VARCHAR(50) NOT NULL DEFAULT 'general' COMMENT 'vd: notification, password_reset, payslip',
      status ENUM('pending','sent','failed','skipped') NOT NULL DEFAULT 'pending'
        COMMENT 'skipped = chua cau hinh SMTP (moi truong dev)',
      attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
      last_error VARCHAR(1000) NULL,
      attachment_name VARCHAR(255) NULL,
      attachment_path VARCHAR(500) NULL COMMENT 'Duong dan file dinh kem tren server (vd phieu luong PDF)',
      scheduled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sent_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_email_outbox_status (status, scheduled_at),
      KEY idx_email_outbox_to (to_email)
    ) ${TABLE_OPTIONS}`,
    ...permissionInserts(),
  ],
  down: [
    `DELETE FROM role_permissions WHERE module IN (${PHASE2_MODULES.map((m) => `'${m}'`).join(',')})
       OR (module = 'reports' AND action = 'manage')`,
    'DROP TABLE IF EXISTS email_outbox',
  ],
};

export default migration;
