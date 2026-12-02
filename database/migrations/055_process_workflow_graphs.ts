import type { Migration } from '../types';

/**
 * Quy trinh dang so do (workflow): nut bat dau / viec can lam / phe duyet / ket thuc,
 * phe duyet co 2 nhanh Duyet / Tu choi (tu choi co the quay lai buoc truoc de lam lai).
 *
 * - process_templates.graph: so do {version, nodes[], edges[]}.
 * - process_template_steps.node_id: bang phan chieu cac buoc tu so do (dung cho danh sach, dem buoc).
 * - process_instances.graph_snapshot: ban chup so do khi khoi tao phieu (sua mau khong anh huong phieu dang chay).
 * - process_instances.planned_steps: so buoc tren duong chinh (tinh tien do); end_node_id: nut ket thuc da toi.
 * - process_instance_steps.node_id: buoc duoc tao KHI KICH HOAT nut; 1 nut co the kich hoat nhieu lan (vong lam lai).
 *
 * Chuyen du lieu cu: moi mau / phieu tuan tu -> so do tuong duong Bat dau -> s1 -> ... -> Ket thuc
 * (buoc phe duyet: nhanh Duyet sang buoc ke tiep, khong co nhanh Tu choi = tu choi ket thuc phieu).
 * Cac buoc 'pending' tao san cua phieu cu bi xoa vi nay buoc chi duoc tao khi kich hoat.
 *
 * Tuong thich TiDB: ALTER them cot tach rieng voi ALTER them KEY.
 */

const GAP_Y = 140;

/** Dung so do tu bang buoc (template_steps hoac instance_steps) bang ham JSON cua MySQL/TiDB */
function buildGraphSql(opts: { target: string; targetKey: string; targetCol: string; stepTable: string; parentCol: string }): string {
  const { target, targetKey, targetCol, stepTable, parentCol } = opts;
  return `
UPDATE ${target} w
JOIN (
  SELECT s.${parentCol} AS parent_id,
    MIN(s.sort_order) AS min_order,
    MAX(s.sort_order) AS max_order,
    JSON_ARRAYAGG(JSON_OBJECT(
      'id', CONCAT('s', s.sort_order),
      'type', s.step_type,
      'x', -124,
      'y', s.sort_order * ${GAP_Y},
      'data', JSON_OBJECT(
        'name', s.name,
        'description', s.description,
        'checklist', s.checklist,
        'assignee_type', s.assignee_type,
        'assignee_role', s.assignee_role,
        'assignee_user_id', s.assignee_user_id,
        'duration_days', s.duration_days,
        'is_required', IF(s.is_required = 1, CAST('true' AS JSON), CAST('false' AS JSON))
      )
    )) AS step_nodes,
    JSON_ARRAYAGG(JSON_OBJECT(
      'id', CONCAT('e_s', s.sort_order),
      'source', CONCAT('s', s.sort_order),
      'target', COALESCE(
        (SELECT CONCAT('s', MIN(x.sort_order)) FROM ${stepTable} x
         WHERE x.${parentCol} = s.${parentCol} AND x.sort_order > s.sort_order),
        'end'),
      'branch', IF(s.step_type = 'approval', 'approved', 'next')
    )) AS step_edges
  FROM ${stepTable} s
  GROUP BY s.${parentCol}
) g ON g.parent_id = w.${targetKey}
SET w.${targetCol} = JSON_OBJECT(
  'version', 1,
  'nodes', JSON_MERGE_PRESERVE(
    JSON_ARRAY(JSON_OBJECT('id', 'start', 'type', 'start', 'x', -84, 'y', 0, 'data', JSON_OBJECT('name', 'Bắt đầu'))),
    g.step_nodes,
    JSON_ARRAY(JSON_OBJECT('id', 'end', 'type', 'end', 'x', -84, 'y', (g.max_order + 1) * ${GAP_Y}, 'data', JSON_OBJECT('name', 'Hoàn thành', 'outcome', 'completed')))
  ),
  'edges', JSON_MERGE_PRESERVE(
    JSON_ARRAY(JSON_OBJECT('id', 'e_start', 'source', 'start', 'target', CONCAT('s', g.min_order), 'branch', 'next')),
    g.step_edges
  )
)
WHERE w.${targetCol} IS NULL`;
}

const migration: Migration = {
  description: 'Quy trinh dang so do: nhanh duyet / tu choi, vong lam lai, chup so do theo phieu',
  up: [
    "ALTER TABLE process_templates ADD COLUMN graph JSON NULL COMMENT 'So do quy trinh {version, nodes, edges}'",
    "ALTER TABLE process_template_steps ADD COLUMN node_id VARCHAR(40) NULL COMMENT 'Ma nut trong so do'",
    `ALTER TABLE process_instances
      ADD COLUMN graph_snapshot JSON NULL COMMENT 'Ban chup so do luc khoi tao phieu',
      ADD COLUMN planned_steps SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'So buoc tren duong chinh (tinh tien do)',
      ADD COLUMN end_node_id VARCHAR(40) NULL COMMENT 'Nut ket thuc phieu da toi'`,
    "ALTER TABLE process_instance_steps ADD COLUMN node_id VARCHAR(40) NULL COMMENT 'Nut duoc kich hoat (1 nut co the kich hoat nhieu lan)'",
    'ALTER TABLE process_instance_steps ADD KEY idx_process_instance_steps_node (instance_id, node_id)',

    // Chuyen du lieu mau quy trinh
    "UPDATE process_template_steps SET node_id = CONCAT('s', sort_order) WHERE node_id IS NULL",
    buildGraphSql({ target: 'process_templates', targetKey: 'id', targetCol: 'graph', stepTable: 'process_template_steps', parentCol: 'template_id' }),

    // Chuyen du lieu phieu: chup so do tu cac buoc da tao san, roi bo cac buoc chua kich hoat
    "UPDATE process_instance_steps SET node_id = CONCAT('s', sort_order) WHERE node_id IS NULL",
    buildGraphSql({ target: 'process_instances', targetKey: 'id', targetCol: 'graph_snapshot', stepTable: 'process_instance_steps', parentCol: 'instance_id' }),
    'UPDATE process_instances i SET planned_steps = (SELECT COUNT(*) FROM process_instance_steps s WHERE s.instance_id = i.id)',
    "UPDATE process_instances SET end_node_id = 'end' WHERE status = 'completed'",
    "DELETE FROM process_instance_steps WHERE status = 'pending' AND started_at IS NULL AND completed_at IS NULL",
  ],
  down: [
    'ALTER TABLE process_instance_steps DROP KEY idx_process_instance_steps_node',
    'ALTER TABLE process_instance_steps DROP COLUMN node_id',
    'ALTER TABLE process_instances DROP COLUMN graph_snapshot, DROP COLUMN planned_steps, DROP COLUMN end_node_id',
    'ALTER TABLE process_template_steps DROP COLUMN node_id',
    'ALTER TABLE process_templates DROP COLUMN graph',
  ],
};

export default migration;
