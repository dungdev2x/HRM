import { defaultPermissionsFor, PHASE4_MODULES } from '../../src/lib/permissions';
import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const SYSTEM_ROLES = ['admin', 'hr', 'accountant', 'manager', 'employee'];

/** Cap quyen mac dinh module 'tasks' cho cac vai tro he thong */
function permissionInserts(): string[] {
  const out: string[] = [];
  for (const role of SYSTEM_ROLES) {
    const keys = defaultPermissionsFor(role).filter((k) => (PHASE4_MODULES as readonly string[]).includes(k.split(':')[0]));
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
 * Module Cong viec:
 * - tasks: cong viec (kanban 4 cot: Chua thuc hien / Dang thuc hien / Nghiem thu / Hoan thanh)
 * - task_checklist_items: danh sach viec con
 * - task_comments: trao doi
 * - task_activities: lich su thay doi
 */
const migration: Migration = {
  description: 'Module cong viec: tasks, checklist, binh luan, lich su + quyen mac dinh',
  up: [
    `CREATE TABLE tasks (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      description TEXT NULL,
      status ENUM('todo', 'in_progress', 'review', 'done') NOT NULL DEFAULT 'todo'
        COMMENT 'todo = Chua thuc hien, in_progress = Dang thuc hien, review = Nghiem thu, done = Hoan thanh',
      priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
      assignee_id INT UNSIGNED NULL COMMENT 'Nguoi thuc hien',
      reporter_id INT UNSIGNED NULL COMMENT 'Nguoi giao viec (nghiem thu)',
      created_by INT UNSIGNED NULL COMMENT 'Tai khoan tao',
      start_date DATE NULL,
      due_date DATE NULL,
      progress TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Tien do 0-100 (%)',
      sort_order INT NOT NULL DEFAULT 0 COMMENT 'Thu tu trong cot kanban',
      completed_at DATETIME NULL,
      ${TIMESTAMPS},
      KEY idx_tasks_status_order (status, sort_order),
      KEY idx_tasks_assignee (assignee_id, status),
      KEY idx_tasks_reporter (reporter_id),
      KEY idx_tasks_due (due_date),
      CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_tasks_reporter FOREIGN KEY (reporter_id) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_tasks_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE task_checklist_items (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      task_id INT UNSIGNED NOT NULL,
      content VARCHAR(255) NOT NULL,
      is_done TINYINT(1) NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      ${TIMESTAMPS},
      KEY idx_task_checklist_task (task_id, sort_order),
      CONSTRAINT fk_task_checklist_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE task_comments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      task_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NULL,
      content TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_task_comments_task (task_id, created_at),
      CONSTRAINT fk_task_comments_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
      CONSTRAINT fk_task_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE task_activities (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      task_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NULL,
      action VARCHAR(40) NOT NULL COMMENT 'created | updated | status | assigned | commented | checklist',
      detail VARCHAR(500) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_task_activities_task (task_id, created_at),
      CONSTRAINT fk_task_activities_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
      CONSTRAINT fk_task_activities_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    ...permissionInserts(),
  ],
  down: [
    "DELETE FROM role_permissions WHERE module = 'tasks'",
    'DROP TABLE IF EXISTS task_activities',
    'DROP TABLE IF EXISTS task_comments',
    'DROP TABLE IF EXISTS task_checklist_items',
    'DROP TABLE IF EXISTS tasks',
  ],
};

export default migration;
