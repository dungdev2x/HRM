import 'server-only';
import { execute, insertRow, query, queryOne, transaction, updateRow } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { can } from '@/lib/permissions';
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
  SELECT s.*, r.name AS role_name, u.full_name AS user_name
  FROM approval_workflow_steps s
  LEFT JOIN roles r ON r.code = s.role_code
  LEFT JOIN users u ON u.id = s.user_id`;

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
  return workflows.map((w) => ({ ...w, steps: steps.filter((s) => s.workflow_id === w.id) }));
}

export async function getWorkflow(id: number): Promise<ApprovalWorkflowWithSteps> {
  const wf = await queryOne<ApprovalWorkflow>('SELECT * FROM approval_workflows WHERE id = ?', [id]);
  if (!wf) throw new NotFoundError('Luồng duyệt');
  const steps = await query<ApprovalWorkflowStepWithNames>(`${SELECT_STEPS} WHERE s.workflow_id = ? ORDER BY s.step_order`, [id]);
  return { ...wf, steps };
}

/** Tao moi (id = undefined) hoac cap nhat luong; cac buoc duoc thay the toan bo theo thu tu gui len */
export async function saveWorkflow(input: WorkflowInput, id?: number): Promise<number> {
  return transaction(async (conn) => {
    const data = {
      request_type: input.request_type,
      name: input.name,
      description: input.description,
      condition_min_days: input.condition_min_days,
      condition_min_amount: input.condition_min_amount,
      is_active: input.is_active,
      priority: input.priority,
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
    for (const [i, step] of input.steps.entries()) {
      await insertRow(
        'approval_workflow_steps',
        {
          workflow_id: workflowId,
          step_order: i + 1,
          name: step.name,
          approver_type: step.approver_type,
          role_code: step.approver_type === 'role' ? step.role_code : null,
          user_id: step.approver_type === 'specific_user' ? step.user_id : null,
          allow_self_skip: step.allow_self_skip,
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

/** Uy quyen lien quan toi nguoi dung (cua minh hoac duoc giao); quan tri thay tat ca */
export async function listDelegations(user: SessionUser): Promise<ApprovalDelegationWithNames[]> {
  const all = can(user.role, 'approvals', 'manage');
  const rows = await query<ApprovalDelegationWithNames>(
    `${SELECT_DELEGATION} ${all ? '' : 'WHERE d.from_user_id = ? OR d.to_user_id = ?'} ORDER BY d.is_active DESC, d.end_date DESC`,
    all ? [] : [user.id, user.id],
  );
  return rows.map(normalizeDelegation);
}

export async function createDelegation(input: DelegationInput, user: SessionUser): Promise<number> {
  const fromUserId = input.from_user_id && can(user.role, 'approvals', 'manage') ? input.from_user_id : user.id;
  if (input.from_user_id && input.from_user_id !== user.id && !can(user.role, 'approvals', 'manage')) {
    throw new ForbiddenError('Bạn chỉ được ủy quyền duyệt của chính mình');
  }
  if (fromUserId === input.to_user_id) throw new AppError('Không thể ủy quyền cho chính mình', 422, { to_user_id: ['Chọn người khác'] });
  const target = await queryOne<{ id: number }>('SELECT id FROM users WHERE id = ? AND is_active = 1', [input.to_user_id]);
  if (!target) throw new AppError('Người được ủy quyền không tồn tại hoặc đã bị khóa', 422, { to_user_id: ['Người dùng không hợp lệ'] });
  return insertRow('approval_delegations', {
    from_user_id: fromUserId,
    to_user_id: input.to_user_id,
    start_date: input.start_date,
    end_date: input.end_date,
    request_types: input.request_types ? JSON.stringify(input.request_types) : null,
    reason: input.reason,
    is_active: true,
    created_by: user.id,
  });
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

export async function roleCodeOptions(): Promise<SelectOption[]> {
  const rows = await query<{ code: string; name: string }>('SELECT code, name FROM roles ORDER BY is_system DESC, id');
  return rows.map((r) => ({ value: r.code, label: r.name }));
}
