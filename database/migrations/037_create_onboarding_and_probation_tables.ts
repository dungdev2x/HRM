import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const migration: Migration = {
  description: 'Checklist tiep nhan / nghi viec va phieu danh gia thu viec',
  up: [
    `CREATE TABLE checklist_templates (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      checklist_type ENUM('onboarding','offboarding') NOT NULL,
      description VARCHAR(500) NULL,
      is_default TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Mau mac dinh tu ap dung khi tuyen moi / nghi viec',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      ${TIMESTAMPS},
      KEY idx_checklist_templates_type (checklist_type, is_default)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE checklist_template_items (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      template_id INT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      description VARCHAR(1000) NULL,
      assignee_type ENUM('hr','manager','employee','it','accountant') NOT NULL DEFAULT 'hr',
      due_offset_days SMALLINT NOT NULL DEFAULT 0 COMMENT 'So ngay so voi ngay moc, co the am',
      sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      KEY idx_checklist_template_items_template (template_id, sort_order),
      CONSTRAINT fk_checklist_template_items_template FOREIGN KEY (template_id) REFERENCES checklist_templates(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE employee_checklists (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      template_id INT UNSIGNED NULL,
      checklist_type ENUM('onboarding','offboarding') NOT NULL,
      reference_date DATE NOT NULL COMMENT 'Ngay vao lam (onboarding) / ngay lam viec cuoi (offboarding)',
      status ENUM('in_progress','completed') NOT NULL DEFAULT 'in_progress',
      completed_at DATETIME NULL,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_employee_checklists_employee (employee_id, checklist_type),
      KEY idx_employee_checklists_status (status),
      CONSTRAINT fk_employee_checklists_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_employee_checklists_template FOREIGN KEY (template_id) REFERENCES checklist_templates(id) ON DELETE SET NULL,
      CONSTRAINT fk_employee_checklists_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE employee_checklist_items (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      checklist_id INT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      description VARCHAR(1000) NULL,
      assignee_type ENUM('hr','manager','employee','it','accountant') NOT NULL DEFAULT 'hr',
      assignee_user_id INT UNSIGNED NULL COMMENT 'Nguoi cu the (quan ly / chinh nhan vien); NULL = theo vai tro',
      due_date DATE NULL,
      status ENUM('pending','done','skipped') NOT NULL DEFAULT 'pending',
      done_by INT UNSIGNED NULL,
      done_at DATETIME NULL,
      note VARCHAR(1000) NULL,
      sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      KEY idx_checklist_items_checklist (checklist_id, sort_order),
      KEY idx_checklist_items_assignee (assignee_user_id, status),
      CONSTRAINT fk_checklist_items_checklist FOREIGN KEY (checklist_id) REFERENCES employee_checklists(id) ON DELETE CASCADE,
      CONSTRAINT fk_checklist_items_assignee FOREIGN KEY (assignee_user_id) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_checklist_items_done_by FOREIGN KEY (done_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE probation_reviews (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT UNSIGNED NOT NULL,
      reviewer_employee_id INT UNSIGNED NULL COMMENT 'Quan ly danh gia',
      probation_end_date DATE NOT NULL,
      criteria_scores JSON NULL COMMENT 'Diem 1-5 theo tieu chi',
      strengths TEXT NULL,
      improvements TEXT NULL,
      recommendation ENUM('pass','extend','fail') NULL,
      extend_until DATE NULL,
      manager_submitted_at DATETIME NULL,
      hr_decision ENUM('pending','pass','extend','fail') NOT NULL DEFAULT 'pending',
      hr_note VARCHAR(1000) NULL,
      decided_by INT UNSIGNED NULL,
      decided_at DATETIME NULL,
      status ENUM('pending_manager','pending_hr','completed','cancelled') NOT NULL DEFAULT 'pending_manager',
      ${TIMESTAMPS},
      KEY idx_probation_reviews_employee (employee_id),
      KEY idx_probation_reviews_status (status),
      CONSTRAINT fk_probation_reviews_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      CONSTRAINT fk_probation_reviews_reviewer FOREIGN KEY (reviewer_employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CONSTRAINT fk_probation_reviews_decider FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('onboarding.auto_checklist', 'true', 'boolean', 'onboarding', 'Tự tạo checklist khi tuyển mới / nghỉ việc', 'Dùng mẫu checklist mặc định'),
      ('onboarding.probation_review_days', '15', 'number', 'onboarding', 'Tạo phiếu đánh giá thử việc trước (ngày)', 'Số ngày trước ngày kết thúc thử việc')`,
  ],
  down: [
    "DELETE FROM system_settings WHERE setting_key IN ('onboarding.auto_checklist','onboarding.probation_review_days')",
    'DROP TABLE IF EXISTS probation_reviews',
    'DROP TABLE IF EXISTS employee_checklist_items',
    'DROP TABLE IF EXISTS employee_checklists',
    'DROP TABLE IF EXISTS checklist_template_items',
    'DROP TABLE IF EXISTS checklist_templates',
  ],
};

export default migration;
