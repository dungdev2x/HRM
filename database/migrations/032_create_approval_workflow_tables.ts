import { TABLE_OPTIONS, TIMESTAMPS, type Migration } from '../types';

const REQUEST_TYPES = `'leave','overtime','attendance_adjustment','expense_claim','salary_advance','resignation','business_trip','profile_change','probation_review'`;

interface DefaultStep {
  name: string;
  approver_type: 'direct_manager' | 'department_head' | 'role' | 'specific_user';
  role_code?: string;
}

interface DefaultWorkflow {
  request_type: string;
  name: string;
  description: string;
  condition_min_days?: number;
  condition_min_amount?: number;
  priority: number;
  steps: DefaultStep[];
}

const MANAGER: DefaultStep = { name: 'Quản lý trực tiếp', approver_type: 'direct_manager' };
const HR: DefaultStep = { name: 'Phòng Nhân sự', approver_type: 'role', role_code: 'hr' };
const ACCOUNTANT: DefaultStep = { name: 'Kế toán', approver_type: 'role', role_code: 'accountant' };

/** Luong duyet mac dinh (duoc tao ngay trong migration de CSDL dung duoc ma khong can seed) */
const DEFAULT_WORKFLOWS: DefaultWorkflow[] = [
  { request_type: 'leave', name: 'Nghỉ phép - mặc định', description: 'Quản lý trực tiếp duyệt', priority: 0, steps: [MANAGER] },
  {
    request_type: 'leave',
    name: 'Nghỉ phép dài ngày (trên 3 ngày)',
    description: 'Đơn từ 3,5 ngày trở lên cần thêm Phòng Nhân sự duyệt',
    condition_min_days: 3.5,
    priority: 10,
    steps: [MANAGER, HR],
  },
  { request_type: 'overtime', name: 'Làm thêm giờ - mặc định', description: 'Quản lý trực tiếp duyệt', priority: 0, steps: [MANAGER] },
  {
    request_type: 'attendance_adjustment',
    name: 'Giải trình chấm công - mặc định',
    description: 'Quản lý trực tiếp duyệt',
    priority: 0,
    steps: [MANAGER],
  },
  { request_type: 'business_trip', name: 'Công tác - mặc định', description: 'Quản lý trực tiếp duyệt', priority: 0, steps: [MANAGER] },
  {
    request_type: 'expense_claim',
    name: 'Đề nghị thanh toán - mặc định',
    description: 'Quản lý trực tiếp duyệt, sau đó Kế toán duyệt',
    priority: 0,
    steps: [MANAGER, ACCOUNTANT],
  },
  { request_type: 'salary_advance', name: 'Tạm ứng lương - mặc định', description: 'Kế toán duyệt', priority: 0, steps: [ACCOUNTANT] },
  {
    request_type: 'resignation',
    name: 'Nghỉ việc - mặc định',
    description: 'Quản lý trực tiếp duyệt, sau đó Phòng Nhân sự duyệt',
    priority: 0,
    steps: [MANAGER, HR],
  },
  { request_type: 'profile_change', name: 'Cập nhật hồ sơ - mặc định', description: 'Phòng Nhân sự duyệt', priority: 0, steps: [HR] },
  {
    request_type: 'probation_review',
    name: 'Đánh giá thử việc - mặc định',
    description: 'Quản lý trực tiếp đánh giá, Phòng Nhân sự chốt',
    priority: 0,
    steps: [MANAGER, HR],
  },
];

const q = (v: string | number | null | undefined): string =>
  v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`;

function defaultInserts(): string[] {
  const out: string[] = [];
  for (const wf of DEFAULT_WORKFLOWS) {
    out.push(
      `INSERT INTO approval_workflows (request_type, name, description, condition_min_days, condition_min_amount, is_active, priority)
       VALUES (${q(wf.request_type)}, ${q(wf.name)}, ${q(wf.description)}, ${q(wf.condition_min_days)}, ${q(wf.condition_min_amount)}, 1, ${wf.priority})`,
    );
    wf.steps.forEach((s, i) => {
      out.push(
        `INSERT INTO approval_workflow_steps (workflow_id, step_order, name, approver_type, role_code, user_id, allow_self_skip)
         VALUES ((SELECT id FROM approval_workflows WHERE request_type = ${q(wf.request_type)} AND name = ${q(wf.name)} LIMIT 1),
                 ${i + 1}, ${q(s.name)}, ${q(s.approver_type)}, ${q(s.role_code)}, NULL, 1)`,
      );
    });
  }
  return out;
}

const migration: Migration = {
  description: 'Tao bang luong phe duyet nhieu cap, tien trinh duyet, uy quyen duyet',
  up: [
    `CREATE TABLE approval_workflows (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      request_type ENUM(${REQUEST_TYPES}) NOT NULL,
      name VARCHAR(150) NOT NULL,
      description VARCHAR(255) NULL,
      condition_min_days DECIMAL(6,1) NULL COMMENT 'Ap dung khi so ngay >= nguong',
      condition_min_amount DECIMAL(15,2) NULL COMMENT 'Ap dung khi so tien >= nguong',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      priority INT NOT NULL DEFAULT 0 COMMENT 'Nhieu luong cung khop: uu tien cao hon thang',
      ${TIMESTAMPS},
      KEY idx_approval_workflows_type (request_type, is_active)
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE approval_workflow_steps (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      workflow_id INT UNSIGNED NOT NULL,
      step_order TINYINT UNSIGNED NOT NULL,
      name VARCHAR(150) NOT NULL,
      approver_type ENUM('direct_manager','department_head','role','specific_user') NOT NULL,
      role_code VARCHAR(50) NULL,
      user_id INT UNSIGNED NULL,
      allow_self_skip TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Bo qua buoc neu nguoi duyet = nguoi gui hoac khong xac dinh',
      UNIQUE KEY uq_workflow_step (workflow_id, step_order),
      CONSTRAINT fk_workflow_steps_workflow FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE CASCADE,
      CONSTRAINT fk_workflow_steps_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE approval_requests (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      request_type ENUM(${REQUEST_TYPES}) NOT NULL,
      request_id INT UNSIGNED NOT NULL,
      workflow_id INT UNSIGNED NULL,
      workflow_name VARCHAR(150) NULL,
      steps_snapshot JSON NOT NULL COMMENT 'Ban sao cac buoc tai thoi diem gui don',
      current_step TINYINT UNSIGNED NOT NULL DEFAULT 1,
      total_steps TINYINT UNSIGNED NOT NULL DEFAULT 1,
      status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
      requester_employee_id INT UNSIGNED NOT NULL,
      submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME NULL,
      UNIQUE KEY uq_approval_request (request_type, request_id),
      KEY idx_approval_requests_status (status),
      CONSTRAINT fk_approval_requests_workflow FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE SET NULL,
      CONSTRAINT fk_approval_requests_employee FOREIGN KEY (requester_employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE approval_request_approvers (
      approval_request_id INT UNSIGNED NOT NULL,
      step_order TINYINT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      PRIMARY KEY (approval_request_id, step_order, user_id),
      KEY idx_request_approvers_user (user_id),
      CONSTRAINT fk_request_approvers_request FOREIGN KEY (approval_request_id) REFERENCES approval_requests(id) ON DELETE CASCADE,
      CONSTRAINT fk_request_approvers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE approval_actions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      approval_request_id INT UNSIGNED NOT NULL,
      step_order TINYINT UNSIGNED NOT NULL,
      approver_user_id INT UNSIGNED NULL COMMENT 'Nguoi co tham quyen o buoc (nguoi uy quyen neu duyet thay)',
      acted_by_user_id INT UNSIGNED NULL COMMENT 'Nguoi thuc te bam duyet',
      action ENUM('approved','rejected','skipped') NOT NULL,
      comment VARCHAR(500) NULL,
      acted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_approval_actions_request (approval_request_id, step_order),
      CONSTRAINT fk_approval_actions_request FOREIGN KEY (approval_request_id) REFERENCES approval_requests(id) ON DELETE CASCADE,
      CONSTRAINT fk_approval_actions_approver FOREIGN KEY (approver_user_id) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_approval_actions_actor FOREIGN KEY (acted_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    `CREATE TABLE approval_delegations (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      from_user_id INT UNSIGNED NOT NULL COMMENT 'Nguoi vang mat (uy quyen)',
      to_user_id INT UNSIGNED NOT NULL COMMENT 'Nguoi duoc uy quyen duyet thay',
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      request_types JSON NULL COMMENT 'NULL = moi loai don',
      reason VARCHAR(255) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by INT UNSIGNED NULL,
      ${TIMESTAMPS},
      KEY idx_delegations_to (to_user_id, is_active, start_date, end_date),
      CONSTRAINT fk_delegations_from FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_delegations_to FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_delegations_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ${TABLE_OPTIONS}`,
    ...defaultInserts(),
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES
      ('approval.notify_requester_each_step', '1', 'boolean', 'attendance', 'Báo người gửi đơn sau mỗi bước duyệt', 'Gửi thông báo cho người gửi khi một bước được duyệt và đơn chuyển sang bước tiếp theo')`,
  ],
  down: [
    "DELETE FROM system_settings WHERE setting_key = 'approval.notify_requester_each_step'",
    'DROP TABLE IF EXISTS approval_delegations',
    'DROP TABLE IF EXISTS approval_actions',
    'DROP TABLE IF EXISTS approval_request_approvers',
    'DROP TABLE IF EXISTS approval_requests',
    'DROP TABLE IF EXISTS approval_workflow_steps',
    'DROP TABLE IF EXISTS approval_workflows',
  ],
};

export default migration;
