import 'server-only';
import { execute, insertRow, query, queryOne, transaction, updateRow } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { formatDate, todayString } from '@/lib/format';
import { notifyUser } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { findField } from '@/lib/approval-graph/fields';
import { approvalNodesInOrder, linearStepsToGraph, parseGraph, validateGraph } from '@/lib/approval-graph/graph';
import type { GraphIssue, WorkflowGraph } from '@/lib/approval-graph/types';
import type { SelectOption, SessionUser } from '@/types';
import type {
  ApprovalDelegationWithNames,
  ApprovalRequestType,
  ApprovalWorkflow,
  ApprovalWorkflowStepWithNames,
  ApprovalWorkflowWithSteps,
} from '@/types/approval';
import type { DelegationInput, WorkflowInput } from '@/validations/approval';

/** Cau hinh luong duyet & uy quyen duyet */

const SELECT_STEPS = `
  SELECT s.*, r.name AS role_name, COALESCE(u.full_name, p.name) AS user_name
  FROM approval_workflow_steps s
  LEFT JOIN roles r ON r.code = s.role_code
  LEFT JOIN users u ON u.id = s.user_id
  LEFT JOIN positions p ON p.id = s.position_id`;

/** Chuan hoa cot graph (JSON) cua luong; luong cu chua co so do -> so do tuyen tinh tuong duong */
function withGraph(w: ApprovalWorkflow, steps: ApprovalWorkflowStepWithNames[]): ApprovalWorkflowWithSteps {
  return { ...w, graph: parseGraph(w.graph) ?? linearStepsToGraph(steps), steps };
}

/** Gom loi kiem tra so do thanh chi tiet loi API: 'graph' (tong hop) + 'node.<id>' / 'edge.<id>' (to sang tren ban ve) */
function issuesToDetails(issues: GraphIssue[]): Record<string, string[]> {
  const details: Record<string, string[]> = { graph: issues.map((i) => i.message) };
  for (const i of issues) {
    const key = i.node_id ? `node.${i.node_id}` : i.edge_id ? `edge.${i.edge_id}` : null;
    if (key) (details[key] ??= []).push(i.message);
  }
  return details;
}

export async function listWorkflows(requestType?: string): Promise<ApprovalWorkflowWithSteps[]> {
  const workflows = await query<ApprovalWorkflow>(
    `SELECT * FROM approval_workflows ${requestType ? 'WHERE request_type = ?' : ''} ORDER BY request_type, priority DESC, id`,
    requestType ? [requestType] : [],
  );
  if (workflows.length === 0) return [];
  const steps = await query<ApprovalWorkflowStepWithNames>(
    `${SELECT_STEPS} WHERE s.workflow_id IN (${workflows.map(() => '?').join(',')}) ORDER BY s.step_order`,
    workflows.map((w) => w.id),
  );
  return workflows.map((w) => withGraph(w, steps.filter((s) => s.workflow_id === w.id)));
}

export async function getWorkflow(id: number): Promise<ApprovalWorkflowWithSteps> {
  const wf = await queryOne<ApprovalWorkflow>('SELECT * FROM approval_workflows WHERE id = ?', [id]);
  if (!wf) throw new NotFoundError('Luồng duyệt');
  const steps = await query<ApprovalWorkflowStepWithNames>(`${SELECT_STEPS} WHERE s.workflow_id = ? ORDER BY s.step_order`, [id]);
  return withGraph(wf, steps);
}

/**
 * Tao moi (id = undefined) hoac cap nhat luong.
 * - So do duoc kiem tra day du (validateGraph) truoc khi luu; loi tra ve kem ma nut de to sang.
 * - approval_workflow_steps duoc ghi lai lam BAN PHAN CHIEU cac buoc duyet (thu tu topo) cho bao cao / tuong thich.
 */
export async function saveWorkflow(input: WorkflowInput, id?: number): Promise<number> {
  const graph: WorkflowGraph | null = input.graph ? parseGraph(input.graph) : input.steps ? linearStepsToGraph(input.steps) : null;
  if (!graph) throw new AppError('Sơ đồ luồng duyệt không hợp lệ', 422, { graph: ['Sơ đồ luồng duyệt không hợp lệ'] });
  const issues = validateGraph(graph, (key) => findField(input.request_type, key));
  if (issues.length) throw new AppError(`Sơ đồ chưa hợp lệ: ${issues[0].message}`, 422, issuesToDetails(issues));
  const mirror = approvalNodesInOrder(graph);

  return transaction(async (conn) => {
    const data = {
      request_type: input.request_type,
      name: input.name,
      description: input.description,
      condition_min_days: input.condition_min_days,
      condition_min_amount: input.condition_min_amount,
      is_active: input.is_active,
      priority: input.priority,
      graph: JSON.stringify(graph),
    };
    let workflowId = id;
    if (workflowId) {
      const exists = await queryOne<{ id: number }>('SELECT id FROM approval_workflows WHERE id = ?', [workflowId], conn);
      if (!exists) throw new NotFoundError('Luồng duyệt');
      await updateRow('approval_workflows', workflowId, data, conn);
      await execute('DELETE FROM approval_workflow_steps WHERE workflow_id = ?', [workflowId], conn);
    } else {
      workflowId = await insertRow('approval_workflows', data, conn);
    }
    for (const [i, node] of mirror.entries()) {
      const d = node.data;
      await insertRow(
        'approval_workflow_steps',
        {
          workflow_id: workflowId,
          step_order: i + 1,
          node_id: node.id,
          name: d.name,
          approver_type: d.approver_type,
          role_code: d.approver_type === 'role' ? d.role_code : null,
          user_id: d.approver_type === 'specific_user' ? d.user_id : null,
          position_id: d.approver_type === 'position' ? d.position_id : null,
          allow_self_skip: d.allow_self_skip,
          approval_mode: d.approval_mode,
          sla_hours: d.sla_hours,
          escalation_action: d.escalation_action,
        },
        conn,
      );
    }
    return workflowId;
  });
}

export async function deleteWorkflow(id: number): Promise<void> {
  await getWorkflow(id);
  // Don dang chay giu nguyen ban sao cac buoc (steps_snapshot), FK workflow_id tu dong ve NULL
  await execute('DELETE FROM approval_workflows WHERE id = ?', [id]);
}

// ------------------------------------------------------------------
// Uy quyen duyet
// ------------------------------------------------------------------

const SELECT_DELEGATION = `
  SELECT d.*, uf.full_name AS from_user_name, ut.full_name AS to_user_name
  FROM approval_delegations d
  JOIN users uf ON uf.id = d.from_user_id
  JOIN users ut ON ut.id = d.to_user_id`;

function normalizeDelegation(d: ApprovalDelegationWithNames): ApprovalDelegationWithNames {
  const types = d.request_types as unknown;
  return { ...d, request_types: typeof types === 'string' ? (JSON.parse(types) as ApprovalRequestType[]) : d.request_types };
}

export type DelegationStatusFilter = 'active' | 'upcoming' | 'ended';

export interface DelegationFilter {
  /** 'all' chi danh cho quan tri (approvals:manage) */
  scope?: 'mine' | 'all';
  status?: DelegationStatusFilter;
  user_id?: number;
}

/** Uy quyen lien quan toi nguoi dung (cua minh hoac duoc giao); quan tri xem duoc toan he thong */
export async function listDelegations(user: SessionUser, filter: DelegationFilter = {}): Promise<ApprovalDelegationWithNames[]> {
  const canAll = can(user.role, 'approvals', 'manage');
  const all = canAll && filter.scope !== 'mine';
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (!all) {
    where.push('(d.from_user_id = ? OR d.to_user_id = ?)');
    params.push(user.id, user.id);
  } else if (filter.user_id) {
    where.push('(d.from_user_id = ? OR d.to_user_id = ?)');
    params.push(filter.user_id, filter.user_id);
  }
  const today = todayString();
  if (filter.status === 'active') {
    where.push('d.is_active = 1 AND d.start_date <= ? AND d.end_date >= ?');
    params.push(today, today);
  } else if (filter.status === 'upcoming') {
    where.push('d.is_active = 1 AND d.start_date > ?');
    params.push(today);
  } else if (filter.status === 'ended') {
    where.push('(d.is_active = 0 OR d.end_date < ?)');
    params.push(today);
  }
  const rows = await query<ApprovalDelegationWithNames>(
    `${SELECT_DELEGATION} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY d.is_active DESC, d.end_date DESC, d.id DESC LIMIT 300`,
    params,
  );
  return rows.map(normalizeDelegation);
}

export interface DelegatedDecision {
  id: number;
  acted_at: string;
  action: 'approved' | 'rejected';
  request_type: ApprovalRequestType;
  request_id: number;
  step_order: number;
  acted_by_name: string;
  approver_name: string;
  comment: string | null;
}

/** Nhat ky "Duyet thay": quyet dinh do nguoi duoc uy quyen thuc hien thay nguoi duyet goc */
export async function listDelegatedDecisions(user: SessionUser, scope: 'mine' | 'all' = 'mine', limit = 50): Promise<DelegatedDecision[]> {
  const all = scope === 'all' && can(user.role, 'approvals', 'manage');
  return query<DelegatedDecision>(
    `SELECT a.id, a.acted_at, a.action, ar.request_type, ar.request_id, a.step_order, a.comment,
       ub.full_name AS acted_by_name, ua.full_name AS approver_name
     FROM approval_actions a
     JOIN approval_requests ar ON ar.id = a.approval_request_id
     JOIN users ub ON ub.id = a.acted_by_user_id
     JOIN users ua ON ua.id = a.approver_user_id
     WHERE a.action IN ('approved','rejected') AND a.acted_by_user_id <> a.approver_user_id
       ${all ? '' : 'AND (a.acted_by_user_id = ? OR a.approver_user_id = ?)'}
     ORDER BY a.id DESC LIMIT ?`,
    all ? [limit] : [user.id, user.id, limit],
  );
}

export async function createDelegation(input: DelegationInput, user: SessionUser): Promise<number> {
  const fromUserId = input.from_user_id && can(user.role, 'approvals', 'manage') ? input.from_user_id : user.id;
  if (input.from_user_id && input.from_user_id !== user.id && !can(user.role, 'approvals', 'manage')) {
    throw new ForbiddenError('Bạn chỉ được ủy quyền duyệt của chính mình');
  }
  if (fromUserId === input.to_user_id) throw new AppError('Không thể ủy quyền cho chính mình', 422, { to_user_id: ['Chọn người khác'] });
  const target = await queryOne<{ id: number }>('SELECT id FROM users WHERE id = ? AND is_active = 1', [input.to_user_id]);
  if (!target) throw new AppError('Người được ủy quyền không tồn tại hoặc đã bị khóa', 422, { to_user_id: ['Người dùng không hợp lệ'] });
  // Trung lap: cung nguoi uy quyen -> cung nguoi duoc uy quyen, thoi gian giao nhau
  const overlap = await queryOne<{ id: number }>(
    `SELECT id FROM approval_delegations
     WHERE is_active = 1 AND from_user_id = ? AND to_user_id = ? AND start_date <= ? AND end_date >= ? LIMIT 1`,
    [fromUserId, input.to_user_id, input.end_date, input.start_date],
  );
  if (overlap) throw new AppError('Đã có ủy quyền cho người này trong khoảng thời gian giao nhau', 409, { start_date: ['Thời gian bị trùng'] });
  // Nguoi duoc uy quyen cung vang mat (da uy quyen cho nguoi khac) -> don se khong co ai xu ly
  const absent = await queryOne<{ id: number }>(
    'SELECT id FROM approval_delegations WHERE is_active = 1 AND from_user_id = ? AND start_date <= ? AND end_date >= ? LIMIT 1',
    [input.to_user_id, input.end_date, input.start_date],
  );
  if (absent) {
    throw new AppError('Người được chọn cũng đang ủy quyền duyệt cho người khác trong khoảng thời gian này, vui lòng chọn người khác', 422, {
      to_user_id: ['Người này vắng mặt trong khoảng thời gian đã chọn'],
    });
  }
  const id = await insertRow('approval_delegations', {
    from_user_id: fromUserId,
    to_user_id: input.to_user_id,
    start_date: input.start_date,
    end_date: input.end_date,
    request_types: input.request_types ? JSON.stringify(input.request_types) : null,
    reason: input.reason,
    is_active: true,
    created_by: user.id,
  });
  const fromName = (await queryOne<{ full_name: string }>('SELECT full_name FROM users WHERE id = ?', [fromUserId]))?.full_name ?? '';
  await notifyUser(input.to_user_id, {
    title: 'Bạn được ủy quyền duyệt thay',
    message: `${fromName} ủy quyền từ ${formatDate(input.start_date)} đến ${formatDate(input.end_date)}${input.reason ? ` · ${input.reason}` : ''}`,
    link: '/approvals',
    type: 'approval',
  });
  return id;
}

/** Thu hoi uy quyen (nguoi uy quyen hoac quan tri) */
export async function revokeDelegation(id: number, user: SessionUser): Promise<void> {
  const d = await queryOne<{ from_user_id: number }>('SELECT from_user_id FROM approval_delegations WHERE id = ?', [id]);
  if (!d) throw new NotFoundError('Ủy quyền');
  if (d.from_user_id !== user.id && !can(user.role, 'approvals', 'manage')) throw new ForbiddenError();
  await execute('UPDATE approval_delegations SET is_active = 0 WHERE id = ?', [id]);
}

/** Lua chon nguoi dung dang hoat dong (cho chon nguoi duyet / nguoi duoc uy quyen) */
export async function activeUserOptions(excludeUserId?: number): Promise<SelectOption[]> {
  const rows = await query<{ id: number; full_name: string; email: string }>(
    'SELECT id, full_name, email FROM users WHERE is_active = 1 ORDER BY full_name',
  );
  return rows.filter((r) => r.id !== excludeUserId).map((r) => ({ value: r.id, label: `${r.full_name} (${r.email})` }));
}

export async function positionOptions(): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string }>('SELECT id, name FROM positions WHERE is_active = 1 ORDER BY name');
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function roleCodeOptions(): Promise<SelectOption[]> {
  const rows = await query<{ code: string; name: string }>('SELECT code, name FROM roles ORDER BY is_system DESC, id');
  return rows.map((r) => ({ value: r.code, label: r.name }));
}
