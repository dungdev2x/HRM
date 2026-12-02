/**
 * Du lieu mau luong duyet dang so do (migration 050):
 *  - Nghi phep (mac dinh): Quan ly truc tiep -> <So ngay nghi > 3?> --Co--> Giam doc -> Ket thuc
 *                                                              \--Khong---------------> Ket thuc
 *    Luong cu "Nghỉ phép dài ngày (trên 3 ngày)" duoc ngung dung vi dieu kien da nam trong so do.
 *  - De nghi thanh toan (mac dinh): Quan ly truc tiep -> Ke toan -> <So tien > 10.000.000?> --Co--> Ke toan truong -> Ket thuc
 *                                                                                    \--Khong----------------------> Ket thuc
 *  - Cac luong khac giu nguyen (migration 050 da chuyen thanh so do tuyen tinh tuong duong).
 * Day chi la CAU HINH MAU: moi nguong / nguoi duyet deu sua duoc trong trinh thiet ke.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { approvalNodesInOrder, validateGraph } from '../../src/lib/approval-graph/graph';
import { findField } from '../../src/lib/approval-graph/fields';
import { DEFAULT_APPROVAL_DATA, type ApprovalNodeData, type WorkflowGraph } from '../../src/lib/approval-graph/types';

/** User dang hoat dong giu chuc vu (theo ma chuc vu) */
async function userByPosition(conn: Connection, positionCode: string): Promise<number | null> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT u.id FROM users u JOIN employees e ON e.id = u.employee_id JOIN positions p ON p.id = e.position_id
     WHERE p.code = ? AND u.is_active = 1 ORDER BY u.id LIMIT 1`,
    [positionCode],
  );
  return rows[0] ? Number(rows[0].id) : null;
}

const approval = (patch: Partial<ApprovalNodeData>): ApprovalNodeData => ({ ...DEFAULT_APPROVAL_DATA, ...patch });

/** Nguoi duyet "cap cao": user giu chuc vu neu co, nguoc lai theo vai tro du phong */
function seniorApprover(name: string, userId: number | null, fallbackRole: string): ApprovalNodeData {
  return userId
    ? approval({ name, approver_type: 'specific_user', user_id: userId, allow_self_skip: true })
    : approval({ name, approver_type: 'role', role_code: fallbackRole, allow_self_skip: true });
}

function leaveGraph(directorUserId: number | null): WorkflowGraph {
  return {
    version: 1,
    nodes: [
      { id: 'start', type: 'start', x: 320, y: 40, data: { name: 'Bắt đầu' } },
      { id: 'manager', type: 'approval', x: 320, y: 170, data: approval({ name: 'Quản lý trực tiếp' }) },
      {
        id: 'long_leave',
        type: 'condition',
        x: 320,
        y: 300,
        data: { name: 'Nghỉ dài ngày?', combinator: 'and', rules: [{ field: 'days', operator: 'gt', value: 3 }] },
      },
      { id: 'director', type: 'approval', x: 170, y: 440, data: seniorApprover('Giám đốc', directorUserId, 'admin') },
      { id: 'end', type: 'end', x: 320, y: 580, data: { name: 'Kết thúc' } },
    ],
    edges: [
      { id: 'e_start', source: 'start', target: 'manager', branch: null },
      { id: 'e_manager', source: 'manager', target: 'long_leave', branch: null },
      { id: 'e_long_yes', source: 'long_leave', target: 'director', branch: 'yes' },
      { id: 'e_long_no', source: 'long_leave', target: 'end', branch: 'no' },
      { id: 'e_director', source: 'director', target: 'end', branch: null },
    ],
  };
}

function expenseGraph(chiefAccountantUserId: number | null): WorkflowGraph {
  return {
    version: 1,
    nodes: [
      { id: 'start', type: 'start', x: 320, y: 40, data: { name: 'Bắt đầu' } },
      { id: 'manager', type: 'approval', x: 320, y: 170, data: approval({ name: 'Quản lý trực tiếp' }) },
      {
        id: 'accountant',
        type: 'approval',
        x: 320,
        y: 300,
        data: approval({ name: 'Kế toán', approver_type: 'role', role_code: 'accountant' }),
      },
      {
        id: 'big_amount',
        type: 'condition',
        x: 320,
        y: 430,
        data: { name: 'Chi phí lớn?', combinator: 'and', rules: [{ field: 'amount', operator: 'gt', value: 10_000_000 }] },
      },
      {
        id: 'chief_accountant',
        type: 'approval',
        x: 170,
        y: 570,
        data: { ...seniorApprover('Kế toán trưởng', chiefAccountantUserId, 'accountant'), sla_hours: 48, escalation_action: 'notify' },
      },
      { id: 'end', type: 'end', x: 320, y: 710, data: { name: 'Kết thúc' } },
    ],
    edges: [
      { id: 'e_start', source: 'start', target: 'manager', branch: null },
      { id: 'e_manager', source: 'manager', target: 'accountant', branch: null },
      { id: 'e_accountant', source: 'accountant', target: 'big_amount', branch: null },
      { id: 'e_big_yes', source: 'big_amount', target: 'chief_accountant', branch: 'yes' },
      { id: 'e_big_no', source: 'big_amount', target: 'end', branch: 'no' },
      { id: 'e_chief', source: 'chief_accountant', target: 'end', branch: null },
    ],
  };
}

/** Ghi so do + ban phan chieu cac buoc (giong saveWorkflow) cho luong theo ten; tao moi neu chua co */
async function upsertGraph(
  conn: Connection,
  requestType: 'leave' | 'expense_claim',
  name: string,
  description: string,
  graph: WorkflowGraph,
): Promise<void> {
  const issues = validateGraph(graph, (k) => findField(requestType, k));
  if (issues.length) throw new Error(`So do mau "${name}" khong hop le: ${issues.map((i) => i.message).join('; ')}`);
  const [found] = await conn.query<RowDataPacket[]>('SELECT id FROM approval_workflows WHERE request_type = ? AND name = ? LIMIT 1', [requestType, name]);
  let id = found[0] ? Number(found[0].id) : 0;
  if (id) {
    await conn.query('UPDATE approval_workflows SET graph = ?, description = ?, is_active = 1 WHERE id = ?', [JSON.stringify(graph), description, id]);
  } else {
    const [res] = await conn.query<ResultSetHeader>(
      'INSERT INTO approval_workflows (request_type, name, description, is_active, priority, graph) VALUES (?, ?, ?, 1, 0, ?)',
      [requestType, name, description, JSON.stringify(graph)],
    );
    id = res.insertId;
  }
  await conn.query('DELETE FROM approval_workflow_steps WHERE workflow_id = ?', [id]);
  for (const [i, node] of approvalNodesInOrder(graph).entries()) {
    const d = node.data;
    await conn.query(
      `INSERT INTO approval_workflow_steps
         (workflow_id, step_order, node_id, name, approver_type, role_code, user_id, position_id, allow_self_skip, approval_mode, sla_hours, escalation_action)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, i + 1, node.id, d.name, d.approver_type, d.role_code, d.user_id, d.position_id, d.allow_self_skip ? 1 : 0, d.approval_mode, d.sla_hours, d.escalation_action],
    );
  }
}

export default async function seedApprovalWorkflowGraphs(conn: Connection): Promise<void> {
  const director = await userByPosition(conn, 'GD');
  const chiefAccountant = await userByPosition(conn, 'KTT');

  await upsertGraph(
    conn,
    'leave',
    'Nghỉ phép - mặc định',
    'Quản lý trực tiếp duyệt; nghỉ trên 3 ngày cần thêm Giám đốc duyệt',
    leaveGraph(director),
  );
  // Dieu kien "dai ngay" da nam trong so do mac dinh -> ngung luong rieng de tranh hai luong cung khop
  await conn.query(
    "UPDATE approval_workflows SET is_active = 0, description = 'Đã thay bằng điều kiện trong luồng Nghỉ phép - mặc định' WHERE request_type = 'leave' AND name = 'Nghỉ phép dài ngày (trên 3 ngày)'",
  );

  await upsertGraph(
    conn,
    'expense_claim',
    'Đề nghị thanh toán - mặc định',
    'Quản lý trực tiếp, Kế toán duyệt; trên 10 triệu cần thêm Kế toán trưởng',
    expenseGraph(chiefAccountant),
  );
}
