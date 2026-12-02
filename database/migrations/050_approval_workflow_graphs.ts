import type { Migration } from '../types';

/**
 * Luong phe duyet dang so do (co dieu kien, SLA, xu ly qua han).
 *
 * - approval_workflows.graph: so do {version, nodes[], edges[]} (nut co toa do x,y de ve lai).
 *   Luong tuyen tinh hien co duoc CHUYEN TU DONG thanh so do tuong duong:
 *   Bat dau -> s1 -> s2 -> ... -> Ket thuc (hanh vi duyet khong doi).
 * - approval_workflow_steps: ban phan chieu cac buoc duyet (them node_id, chuc vu, che do duyet, SLA).
 * - approval_requests: luu duong di thuc te, du lieu don luc gui, moc SLA cua buoc hien tai.
 * - approval_request_approvers.added_by_escalation: nguoi duyet duoc them do qua han (chuyen cap tren).
 * - approval_actions.action them 'escalated' (nhat ky qua han).
 *
 * Tuong thich TiDB: moi ALTER them cot tach rieng voi ALTER them KEY / FOREIGN KEY.
 */

const CENTER_X = 320;
const TOP = 40;
const GAP_Y = 130;

/** Dung so do tu cac buoc cu bang ham JSON cua MySQL/TiDB (chi cho luong chua co so do) */
const BUILD_GRAPHS_FROM_STEPS = `
UPDATE approval_workflows w
JOIN (
  SELECT s.workflow_id,
    MIN(s.step_order) AS min_order,
    MAX(s.step_order) AS max_order,
    JSON_ARRAYAGG(JSON_OBJECT(
      'id', CONCAT('s', s.step_order),
      'type', 'approval',
      'x', ${CENTER_X},
      'y', ${TOP} + s.step_order * ${GAP_Y},
      'data', JSON_OBJECT(
        'name', s.name,
        'approver_type', s.approver_type,
        'role_code', s.role_code,
        'user_id', s.user_id,
        'position_id', NULL,
        'approval_mode', 'any',
        'sla_hours', NULL,
        'escalation_action', 'none',
        'allow_self_skip', IF(s.allow_self_skip = 1, CAST('true' AS JSON), CAST('false' AS JSON))
      )
    )) AS step_nodes,
    JSON_ARRAYAGG(JSON_OBJECT(
      'id', CONCAT('e_s', s.step_order),
      'source', CONCAT('s', s.step_order),
      'target', COALESCE(
        (SELECT CONCAT('s', MIN(x.step_order)) FROM approval_workflow_steps x
         WHERE x.workflow_id = s.workflow_id AND x.step_order > s.step_order),
        'end'),
      'branch', NULL
    )) AS step_edges
  FROM approval_workflow_steps s
  GROUP BY s.workflow_id
) g ON g.workflow_id = w.id
SET w.graph = JSON_OBJECT(
  'version', 1,
  'nodes', JSON_MERGE_PRESERVE(
    JSON_ARRAY(JSON_OBJECT('id', 'start', 'type', 'start', 'x', ${CENTER_X}, 'y', ${TOP}, 'data', JSON_OBJECT('name', 'Bắt đầu'))),
    g.step_nodes,
    JSON_ARRAY(JSON_OBJECT('id', 'end', 'type', 'end', 'x', ${CENTER_X}, 'y', ${TOP} + (g.max_order + 1) * ${GAP_Y}, 'data', JSON_OBJECT('name', 'Kết thúc')))
  ),
  'edges', JSON_MERGE_PRESERVE(
    JSON_ARRAY(JSON_OBJECT('id', 'e_start', 'source', 'start', 'target', CONCAT('s', g.min_order), 'branch', NULL)),
    g.step_edges
  )
)
WHERE w.graph IS NULL`;

const migration: Migration = {
  description: 'Luong phe duyet dang so do: dieu kien re nhanh, che do duyet, SLA & xu ly qua han',
  up: [
    `ALTER TABLE approval_workflows
      ADD COLUMN graph JSON NULL COMMENT 'So do luong duyet {version, nodes, edges}; NULL = luong tuyen tinh cu'`,

    `ALTER TABLE approval_workflow_steps
      MODIFY COLUMN approver_type ENUM('direct_manager','department_head','role','position','specific_user') NOT NULL`,
    `ALTER TABLE approval_workflow_steps
      ADD COLUMN node_id VARCHAR(40) NULL COMMENT 'Ma nut tuong ung trong so do',
      ADD COLUMN position_id INT UNSIGNED NULL COMMENT 'Chuc vu duyet (approver_type = position)',
      ADD COLUMN approval_mode ENUM('any','all') NOT NULL DEFAULT 'any' COMMENT 'any = 1 nguoi duyet la du; all = tat ca',
      ADD COLUMN sla_hours SMALLINT UNSIGNED NULL COMMENT 'Thoi han xu ly buoc (gio)',
      ADD COLUMN escalation_action ENUM('none','notify','escalate_manager','auto_approve') NOT NULL DEFAULT 'none' COMMENT 'Xu ly khi qua han'`,
    `ALTER TABLE approval_workflow_steps
      ADD CONSTRAINT fk_workflow_steps_position FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE SET NULL`,

    `ALTER TABLE approval_requests
      ADD COLUMN route_snapshot JSON NULL COMMENT 'Duong di thuc te qua so do (nut, ket qua dieu kien)',
      ADD COLUMN facts_snapshot JSON NULL COMMENT 'Du lieu don dung de xet dieu kien luc gui',
      ADD COLUMN step_started_at DATETIME NULL COMMENT 'Thoi diem buoc hien tai bat dau',
      ADD COLUMN sla_due_at DATETIME NULL COMMENT 'Han xu ly buoc hien tai (NULL = khong SLA)',
      ADD COLUMN escalated_at DATETIME NULL COMMENT 'Da xu ly qua han cho buoc hien tai'`,
    `ALTER TABLE approval_requests
      ADD KEY idx_approval_requests_sla (status, sla_due_at)`,

    `ALTER TABLE approval_request_approvers
      ADD COLUMN added_by_escalation TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Duoc them do buoc qua han (chuyen cap tren)'`,

    `ALTER TABLE approval_actions
      MODIFY COLUMN action ENUM('approved','rejected','skipped','escalated') NOT NULL`,

    // Chuyen du lieu: buoc cu -> nut so do
    `UPDATE approval_workflow_steps SET node_id = CONCAT('s', step_order) WHERE node_id IS NULL`,
    BUILD_GRAPHS_FROM_STEPS,
  ],
  down: [
    "DELETE FROM approval_actions WHERE action = 'escalated'",
    `ALTER TABLE approval_actions
      MODIFY COLUMN action ENUM('approved','rejected','skipped') NOT NULL`,
    'ALTER TABLE approval_request_approvers DROP COLUMN added_by_escalation',
    'ALTER TABLE approval_requests DROP KEY idx_approval_requests_sla',
    `ALTER TABLE approval_requests
      DROP COLUMN route_snapshot, DROP COLUMN facts_snapshot, DROP COLUMN step_started_at, DROP COLUMN sla_due_at, DROP COLUMN escalated_at`,
    'ALTER TABLE approval_workflow_steps DROP FOREIGN KEY fk_workflow_steps_position',
    // Buoc "theo chuc vu" khong ton tai o phien ban cu -> chuyen ve Phong Nhan su
    "UPDATE approval_workflow_steps SET approver_type = 'role', role_code = 'hr' WHERE approver_type = 'position'",
    `ALTER TABLE approval_workflow_steps
      DROP COLUMN node_id, DROP COLUMN position_id, DROP COLUMN approval_mode, DROP COLUMN sla_hours, DROP COLUMN escalation_action`,
    `ALTER TABLE approval_workflow_steps
      MODIFY COLUMN approver_type ENUM('direct_manager','department_head','role','specific_user') NOT NULL`,
    'ALTER TABLE approval_workflows DROP COLUMN graph',
  ],
};

export default migration;
