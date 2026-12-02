import { defaultPermissionsFor, PHASE5_MODULES } from '../../src/lib/permissions';
import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const SYSTEM_ROLES = ['admin', 'hr', 'accountant', 'manager', 'employee'];

/** Cap quyen mac dinh module 'processes' cho cac vai tro he thong */
function permissionInserts(): string[] {
  const out: string[] = [];
  for (const role of SYSTEM_ROLES) {
    const keys = defaultPermissionsFor(role).filter((k) => (PHASE5_MODULES as readonly string[]).includes(k.split(':')[0]));
    if (keys.length === 0) continue;
    const values = keys.map((k) => {
      const [m, a] = k.split(':');
      return `((SELECT id FROM roles WHERE code = '${role}'), '${m}', '${a}')`;
    });
    out.push(`INSERT IGNORE INTO role_permissions (role_id, module, action) VALUES ${values.join(',\n')}`);
  }
  return out;
}

/**
 * Module Quy trinh (quy trinh nghiep vu cau hinh dong, khac luong phe duyet don):
 * - process_templates / process_template_steps: mau quy trinh va cac buoc theo thu tu
 * - process_instances / process_instance_steps: phieu thuc hien, chup lai cac buoc tai thoi diem khoi tao
 *   (sua mau sau do khong anh huong phieu dang chay)
 *
 * TiDB: tao bang kem KEY/FK ngay trong CREATE TABLE, khong ALTER bo sung.
 */
const migration: Migration = {
  description: 'Module quy trinh: mau quy trinh, buoc, phieu thuc hien + quyen mac dinh',
  up: [
    `CREATE TABLE process_templates (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(50) NOT NULL,
      name VARCHAR(200) NOT NULL,
      category ENUM('hr', 'admin', 'finance', 'it', 'other') NOT NULL DEFAULT 'other',
      description TEXT NULL,
      color VARCHAR(7) NULL COMMENT 'Mau nhan dien #RRGGBB, trong = theo nhom',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by INT UNSIGNED NULL,
      updated_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_process_templates_code (code),
      KEY idx_process_templates_category (category, is_active),
      CONSTRAINT fk_process_templates_created FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_process_templates_updated FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE process_template_steps (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      template_id INT UNSIGNED NOT NULL,
      sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 1,
      name VARCHAR(200) NOT NULL,
      description TEXT NULL,
      checklist TEXT NULL COMMENT 'Danh sach kiem tra, moi dong 1 muc',
      step_type ENUM('task', 'approval') NOT NULL DEFAULT 'task',
      assignee_type ENUM('role', 'user', 'requester', 'subject_manager', 'department_head') NOT NULL DEFAULT 'role',
      assignee_role VARCHAR(50) NULL COMMENT 'Ma vai tro khi assignee_type = role',
      assignee_user_id INT UNSIGNED NULL COMMENT 'Nguoi dung khi assignee_type = user',
      duration_days SMALLINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Thoi han xu ly (SLA, ngay)',
      is_required TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = duoc phep bo qua',
      ${TIMESTAMPS},
      KEY idx_process_template_steps_template (template_id, sort_order),
      KEY idx_process_template_steps_user (assignee_user_id),
      CONSTRAINT fk_process_template_steps_template FOREIGN KEY (template_id) REFERENCES process_templates(id) ON DELETE CASCADE,
      CONSTRAINT fk_process_template_steps_user FOREIGN KEY (assignee_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE process_instances (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      template_id INT UNSIGNED NULL,
      template_name VARCHAR(200) NOT NULL COMMENT 'Ten mau tai thoi diem khoi tao',
      category ENUM('hr', 'admin', 'finance', 'it', 'other') NOT NULL DEFAULT 'other',
      color VARCHAR(7) NULL,
      title VARCHAR(255) NOT NULL,
      subject_employee_id INT UNSIGNED NULL COMMENT 'Nhan vien lien quan',
      requester_id INT UNSIGNED NULL COMMENT 'Nguoi khoi tao (users.id)',
      note TEXT NULL,
      status ENUM('in_progress', 'completed', 'rejected', 'cancelled') NOT NULL DEFAULT 'in_progress',
      current_step_order SMALLINT UNSIGNED NULL COMMENT 'Thu tu buoc dang xu ly, NULL khi da ket thuc',
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      due_date DATE NULL COMMENT 'Han hoan thanh du kien (tong thoi han cac buoc)',
      completed_at DATETIME NULL,
      cancelled_at DATETIME NULL,
      cancel_reason VARCHAR(500) NULL,
      ${TIMESTAMPS},
      KEY idx_process_instances_status (status, started_at),
      KEY idx_process_instances_template (template_id),
      KEY idx_process_instances_subject (subject_employee_id),
      KEY idx_process_instances_requester (requester_id),
      CONSTRAINT fk_process_instances_template FOREIGN KEY (template_id) REFERENCES process_templates(id) ON DELETE SET NULL,
      CONSTRAINT fk_process_instances_subject FOREIGN KEY (subject_employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_process_instances_requester FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE process_instance_steps (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      instance_id INT UNSIGNED NOT NULL,
      sort_order SMALLINT UNSIGNED NOT NULL,
      name VARCHAR(200) NOT NULL,
      description TEXT NULL,
      checklist TEXT NULL,
      step_type ENUM('task', 'approval') NOT NULL DEFAULT 'task',
      assignee_type ENUM('role', 'user', 'requester', 'subject_manager', 'department_head') NOT NULL,
      assignee_role VARCHAR(50) NULL,
      assignee_user_id INT UNSIGNED NULL COMMENT 'Nguoi phu trach da xac dinh khi khoi tao',
      duration_days SMALLINT UNSIGNED NOT NULL DEFAULT 1,
      is_required TINYINT(1) NOT NULL DEFAULT 1,
      due_date DATE NULL,
      status ENUM('pending', 'in_progress', 'done', 'skipped', 'rejected') NOT NULL DEFAULT 'pending',
      started_at DATETIME NULL,
      completed_by INT UNSIGNED NULL,
      completed_at DATETIME NULL,
      note VARCHAR(1000) NULL,
      ${TIMESTAMPS},
      UNIQUE KEY uq_process_instance_steps_order (instance_id, sort_order),
      KEY idx_process_instance_steps_assignee (assignee_user_id, status),
      KEY idx_process_instance_steps_role (assignee_role, status),
      KEY idx_process_instance_steps_completed_by (completed_by),
      CONSTRAINT fk_process_instance_steps_instance FOREIGN KEY (instance_id) REFERENCES process_instances(id) ON DELETE CASCADE,
      CONSTRAINT fk_process_instance_steps_assignee FOREIGN KEY (assignee_user_id) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_process_instance_steps_completed_by FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    ...permissionInserts(),
  ],
  down: [
    "DELETE FROM role_permissions WHERE module = 'processes'",
    'DROP TABLE IF EXISTS process_instance_steps',
    'DROP TABLE IF EXISTS process_instances',
    'DROP TABLE IF EXISTS process_template_steps',
    'DROP TABLE IF EXISTS process_templates',
  ],
};

export default migration;
