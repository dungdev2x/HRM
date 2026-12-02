import 'server-only';
import { execute, getPool, insertRow, query, queryOne, queryScalar, transaction, type Queryable } from '@/lib/db';
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee, notifyUser } from '@/lib/notify';
import { can, type Module } from '@/lib/permissions';
import { findField } from '@/lib/approval-graph/fields';
import {
  delegatesOf,
  isApprovalStepComplete,
  linearStepsToGraph,
  parseGraph,
  resolveActingApprover,
  resolvePath,
  type DelegationLike,
} from '@/lib/approval-graph/graph';
import type { ApprovalNode, RouteEntry, WorkflowGraph } from '@/lib/approval-graph/types';
import type { SessionUser } from '@/types';
import { loadApprovalFacts } from './approval-facts.service';
import {
  APPROVAL_REQUEST_TYPE_LABELS,
  type ApprovalAttributes,
  type ApprovalDecisionResult,
  type ApprovalInboxItem,
  type ApprovalProgress,
  type ApprovalRequestRecord,
  type ApprovalRequestType,
  type ApprovalStepSnapshot,
  type ApprovalTrail,
  type ApprovalTrailStep,
  type ApprovalWorkflow,
  type ApprovalWorkflowStep,
} from '@/types/approval';

/**
 * ============================================================
 * BO MAY PHE DUYET NHIEU CAP (dung chung cho moi loai don)
 * ============================================================
 *
 * Cach dung cho 1 loai don moi (vd P5/P6: 'profile_change', 'probation_review'):
 *
 *   // 1. Khi tao don (trong transaction hoac khong):
 *   await startApproval('profile_change', requestId, employeeId, { days, amount }, conn);
 *
 *   // 2. Khi nguoi duyet bam Duyet / Tu choi:
 *   await transaction(async (conn) => {
 *     const r = await decideApproval('profile_change', requestId, user, 'approved' | 'rejected', comment, conn);
 *     if (r.final) {
 *       // cap nhat trang thai don = r.status ('approved' | 'rejected') va chay tac dong nghiep vu
 *     }
 *   });
 *
 *   // 3. Khi huy don: await cancelApproval('profile_change', requestId, conn);
 *   // 4. Hien thi: getApprovalTrail(type, id) (dong thoi gian), getApprovalProgressMap(type, ids) (cot tien trinh),
 *   //    getDecidableRequestIds(user, type, ids) (an/hien nut Duyet), canUserDecide(user, type, id).
 *
 * Luong duyet chon theo loai don + dieu kien (so ngay / so tien); moi luong la 1 SO DO (migration 050):
 *   Bat dau -> buoc duyet / dieu kien (re nhanh Co/Khong) -> ... -> Ket thuc.
 * Khi gui don: nap du lieu don (approval-facts.service) -> di so do, xet dieu kien -> duong di thuc te.
 * Duong di (cac buoc duyet) duoc chup lai (steps_snapshot + route_snapshot) nen sua luong khong anh huong
 * don dang chay, va nguoi dung thay ngay "Bước 2/3 · chờ Giám đốc".
 * Nguoi duyet o moi buoc duoc xac dinh luc buoc do bat dau va luu vao approval_request_approvers.
 * Buoc che do 'all': chi chuyen buoc khi moi nguoi duyet deu dong y. Tu choi o bat ky dau -> ket thuc.
 * Qua han SLA: xem approval-escalation.service.ts (processApprovalEscalations).
 */

/** Module phan quyen tuong ung tung loai don (dung cho quyen "duyet thay" cua quan tri) */
export const APPROVAL_MODULE_OF: Record<ApprovalRequestType, Module> = {
  leave: 'leave',
  overtime: 'overtime',
  attendance_adjustment: 'attendance',
  expense_claim: 'finance',
  salary_advance: 'finance',
  resignation: 'resignations',
  business_trip: 'business_trips',
  profile_change: 'profile_requests',
  probation_review: 'onboarding',
};

/** Duong dan xem chi tiet don (dung trong Hop duyet & thong bao) */
export function approvalLink(type: ApprovalRequestType, id: number): string {
  switch (type) {
    case 'leave':
      return `/leave/${id}`;
    case 'overtime':
      return `/overtime?status=pending`;
    case 'attendance_adjustment':
      return `/attendance/adjustments?status=pending`;
    case 'expense_claim':
      return `/finance/expense-claims/${id}`;
    case 'salary_advance':
      return `/finance/advances?status=pending`;
    case 'resignation':
      return `/resignations?status=pending`;
    case 'business_trip':
      return `/business-trips/${id}`;
    case 'profile_change':
      return `/profile-requests/${id}`;
    case 'probation_review':
      return `/onboarding/probation/${id}`;
  }
}

/** Buoc du phong khi khong xac dinh duoc nguoi duyet nao */
const FALLBACK_STEP: ApprovalStepSnapshot = {
  step_order: 0,
  name: 'Phòng Nhân sự (dự phòng)',
  approver_type: 'role',
  role_code: 'hr',
  user_id: null,
  allow_self_skip: false,
};

interface UserRow {
  id: number;
  full_name: string;
}

// ------------------------------------------------------------------
// Chon luong & xac dinh nguoi duyet
// ------------------------------------------------------------------

/** Chon luong duyet phu hop nhat: khop dieu kien, cu the hon (nhieu dieu kien) > uu tien > nguong cao hon */
export async function selectWorkflow(
  type: ApprovalRequestType,
  attrs: ApprovalAttributes,
  conn: Queryable = getPool(),
): Promise<{ workflow: ApprovalWorkflow; steps: ApprovalWorkflowStep[]; graph: WorkflowGraph } | null> {
  const workflows = await query<ApprovalWorkflow>(
    `SELECT w.* FROM approval_workflows w
     WHERE w.request_type = ? AND w.is_active = 1
       AND (w.graph IS NOT NULL OR EXISTS (SELECT 1 FROM approval_workflow_steps s WHERE s.workflow_id = w.id))`,
    [type],
    conn,
  );
  const days = attrs.days ?? null;
  const amount = attrs.amount ?? null;
  const matches = workflows.filter((w) => {
    if (w.condition_min_days !== null && (days === null || days < Number(w.condition_min_days))) return false;
    if (w.condition_min_amount !== null && (amount === null || amount < Number(w.condition_min_amount))) return false;
    return true;
  });
  if (matches.length === 0) return null;
  const specificity = (w: ApprovalWorkflow): number => (w.condition_min_days !== null ? 1 : 0) + (w.condition_min_amount !== null ? 1 : 0);
  const threshold = (w: ApprovalWorkflow): number => Number(w.condition_min_days ?? 0) + Number(w.condition_min_amount ?? 0);
  matches.sort(
    (a, b) => specificity(b) - specificity(a) || b.priority - a.priority || threshold(b) - threshold(a) || a.id - b.id,
  );
  const workflow = matches[0];
  const steps = await query<ApprovalWorkflowStep>(
    'SELECT * FROM approval_workflow_steps WHERE workflow_id = ? ORDER BY step_order',
    [workflow.id],
    conn,
  );
  // Luong chua co so do (tao bang phien ban cu) -> so do tuyen tinh tuong duong
  const graph = parseGraph(workflow.graph) ?? linearStepsToGraph(steps);
  return { workflow, steps, graph };
}

async function usersOfEmployee(employeeId: number, conn: Queryable): Promise<number[]> {
  const rows = await query<{ id: number }>('SELECT id FROM users WHERE employee_id = ? AND is_active = 1', [employeeId], conn);
  return rows.map((r) => r.id);
}

/** Truong phong ban cua phong ban (di len phong ban cha neu truong phong la chinh nguoi gui / trong) */
async function departmentHeadUsers(departmentId: number | null, requesterEmployeeId: number, conn: Queryable): Promise<number[]> {
  let current = departmentId;
  const visited = new Set<number>();
  while (current && !visited.has(current)) {
    visited.add(current);
    const dept = await queryOne<{ manager_id: number | null; parent_id: number | null }>(
      'SELECT manager_id, parent_id FROM departments WHERE id = ?',
      [current],
      conn,
    );
    if (!dept) break;
    if (dept.manager_id && dept.manager_id !== requesterEmployeeId) {
      const users = await usersOfEmployee(dept.manager_id, conn);
      if (users.length) return users;
    }
    current = dept.parent_id;
  }
  return [];
}

/** Xac dinh danh sach user duyet cua 1 buoc (da loai bo tai khoan cua chinh nguoi gui) */
export async function resolveStepApprovers(
  step: ApprovalStepSnapshot,
  requesterEmployeeId: number,
  conn: Queryable = getPool(),
): Promise<number[]> {
  const requester = await queryOne<{ manager_id: number | null; department_id: number | null }>(
    'SELECT manager_id, department_id FROM employees WHERE id = ?',
    [requesterEmployeeId],
    conn,
  );
  let ids: number[] = [];
  switch (step.approver_type) {
    case 'direct_manager':
      if (requester?.manager_id) ids = await usersOfEmployee(requester.manager_id, conn);
      if (ids.length === 0) ids = await departmentHeadUsers(requester?.department_id ?? null, requesterEmployeeId, conn);
      break;
    case 'department_head':
      ids = await departmentHeadUsers(requester?.department_id ?? null, requesterEmployeeId, conn);
      break;
    case 'role':
      if (step.role_code) {
        ids = (await query<{ id: number }>('SELECT id FROM users WHERE role = ? AND is_active = 1 ORDER BY id', [step.role_code], conn)).map(
          (r) => r.id,
        );
      }
      break;
    case 'position':
      if (step.position_id) {
        ids = (
          await query<{ id: number }>(
            `SELECT u.id FROM users u JOIN employees e ON e.id = u.employee_id
             WHERE e.position_id = ? AND u.is_active = 1 AND e.status IN ('probation','active','on_leave') ORDER BY u.id`,
            [step.position_id],
            conn,
          )
        ).map((r) => r.id);
      }
      break;
    case 'specific_user':
      if (step.user_id) {
        ids = (await query<{ id: number }>('SELECT id FROM users WHERE id = ? AND is_active = 1', [step.user_id], conn)).map((r) => r.id);
      }
      break;
  }
  const own = new Set(await usersOfEmployee(requesterEmployeeId, conn));
  return Array.from(new Set(ids)).filter((id) => !own.has(id));
}

/** Nguoi duyet du phong: HR, neu khong co thi quan tri he thong (loai tru nguoi gui; cuoi cung chap nhan ca admin la nguoi gui) */
async function fallbackApprovers(requesterEmployeeId: number, conn: Queryable): Promise<number[]> {
  const hr = await resolveStepApprovers(FALLBACK_STEP, requesterEmployeeId, conn);
  if (hr.length) return hr;
  const admins = await resolveStepApprovers({ ...FALLBACK_STEP, role_code: 'admin' }, requesterEmployeeId, conn);
  if (admins.length) return admins;
  return (await query<{ id: number }>("SELECT id FROM users WHERE role = 'admin' AND is_active = 1", [], conn)).map((r) => r.id);
}

// ------------------------------------------------------------------
// Doc tien trinh
// ------------------------------------------------------------------

function normalize(row: ApprovalRequestRecord & { steps_snapshot: ApprovalStepSnapshot[] | string }): ApprovalRequestRecord {
  const snapshot = typeof row.steps_snapshot === 'string' ? (JSON.parse(row.steps_snapshot) as ApprovalStepSnapshot[]) : row.steps_snapshot;
  const rawRoute = row.route_snapshot as unknown;
  const route = typeof rawRoute === 'string' ? (JSON.parse(rawRoute) as RouteEntry[]) : (rawRoute as RouteEntry[] | null | undefined);
  return { ...row, steps_snapshot: snapshot ?? [], route_snapshot: route ?? null };
}

/** Buoc dang cho cua tien trinh (tu ban chup) */
export function currentStepOf(ar: ApprovalRequestRecord): ApprovalStepSnapshot | undefined {
  return ar.steps_snapshot.find((s) => s.step_order === ar.current_step);
}

export async function getApprovalRequest(
  type: ApprovalRequestType,
  requestId: number,
  conn: Queryable = getPool(),
  forUpdate = false,
): Promise<ApprovalRequestRecord | null> {
  const row = await queryOne<ApprovalRequestRecord & { steps_snapshot: ApprovalStepSnapshot[] | string }>(
    `SELECT * FROM approval_requests WHERE request_type = ? AND request_id = ?${forUpdate ? ' FOR UPDATE' : ''}`,
    [type, requestId],
    conn,
  );
  return row ? normalize(row) : null;
}

async function stepApprovers(approvalRequestId: number, stepOrder: number, conn: Queryable): Promise<number[]> {
  return (await stepApproverRows(approvalRequestId, stepOrder, conn)).map((r) => r.user_id);
}

export interface StepApproverRow {
  user_id: number;
  added_by_escalation: boolean;
}

export async function stepApproverRows(approvalRequestId: number, stepOrder: number, conn: Queryable = getPool()): Promise<StepApproverRow[]> {
  return query<StepApproverRow>(
    'SELECT user_id, added_by_escalation FROM approval_request_approvers WHERE approval_request_id = ? AND step_order = ?',
    [approvalRequestId, stepOrder],
    conn,
  );
}

/** Nguoi duyet (goc) da dong y o buoc (che do 'all' can biet ai con chua duyet) */
export async function approvedApprovers(approvalRequestId: number, stepOrder: number, conn: Queryable = getPool()): Promise<number[]> {
  const rows = await query<{ approver_user_id: number }>(
    `SELECT DISTINCT approver_user_id FROM approval_actions
     WHERE approval_request_id = ? AND step_order = ? AND action = 'approved' AND approver_user_id IS NOT NULL`,
    [approvalRequestId, stepOrder],
    conn,
  );
  return rows.map((r) => r.approver_user_id);
}

/** Uy quyen dang hieu luc hom nay co lien quan toi cac user (la nguoi uy quyen hoac nguoi duoc uy quyen) */
export async function effectiveDelegations(userIds: number[], conn: Queryable = getPool()): Promise<DelegationLike[]> {
  if (userIds.length === 0) return [];
  const today = todayString();
  const marks = userIds.map(() => '?').join(',');
  const rows = await query<Omit<DelegationLike, 'request_types'> & { request_types: string[] | string | null }>(
    `SELECT from_user_id, to_user_id, start_date, end_date, request_types, is_active FROM approval_delegations
     WHERE is_active = 1 AND start_date <= ? AND end_date >= ? AND (from_user_id IN (${marks}) OR to_user_id IN (${marks}))`,
    [today, today, ...userIds, ...userIds],
    conn,
  );
  return rows.map((r) => ({
    ...r,
    request_types: typeof r.request_types === 'string' ? (JSON.parse(r.request_types) as string[]) : r.request_types,
  }));
}

/** Cac user da uy quyen duyet cho `userId` (dang hieu luc hom nay, dung loai don) */
async function delegatorsFor(userId: number, type: ApprovalRequestType | null, conn: Queryable): Promise<Map<number, ApprovalRequestType[] | null>> {
  const today = todayString();
  const rows = await query<{ from_user_id: number; request_types: ApprovalRequestType[] | string | null }>(
    `SELECT from_user_id, request_types FROM approval_delegations
     WHERE to_user_id = ? AND is_active = 1 AND start_date <= ? AND end_date >= ?`,
    [userId, today, today],
    conn,
  );
  const map = new Map<number, ApprovalRequestType[] | null>();
  for (const r of rows) {
    const types = typeof r.request_types === 'string' ? (JSON.parse(r.request_types) as ApprovalRequestType[]) : r.request_types;
    if (type && types && types.length > 0 && !types.includes(type)) continue;
    map.set(r.from_user_id, types && types.length > 0 ? types : null);
  }
  return map;
}

// ------------------------------------------------------------------
// Bat dau / chuyen buoc
// ------------------------------------------------------------------

interface Activation {
  step_order: number;
  approvers: number[];
}

/**
 * Kich hoat buoc `fromStep` (hoac buoc tiep theo co nguoi duyet).
 * Buoc khong xac dinh duoc nguoi duyet: allow_self_skip -> ghi "bo qua"; nguoc lai -> nguoi duyet du phong.
 * Tra ve null neu moi buoc con lai deu bi bo qua.
 */
async function activateFrom(ar: ApprovalRequestRecord, fromStep: number, conn: Queryable): Promise<Activation | null> {
  for (let order = fromStep; order <= ar.total_steps; order++) {
    const step = ar.steps_snapshot.find((s) => s.step_order === order);
    if (!step) continue;
    let approvers = await resolveStepApprovers(step, ar.requester_employee_id, conn);
    if (approvers.length === 0 && !step.allow_self_skip) approvers = await fallbackApprovers(ar.requester_employee_id, conn);
    if (approvers.length === 0) {
      await insertRow(
        'approval_actions',
        {
          approval_request_id: ar.id,
          step_order: order,
          action: 'skipped',
          comment: 'Tự động bỏ qua: không xác định được người duyệt hoặc người duyệt chính là người gửi đơn',
        },
        conn,
      );
      continue;
    }
    await execute('DELETE FROM approval_request_approvers WHERE approval_request_id = ? AND step_order = ?', [ar.id, order], conn);
    await execute(
      `INSERT INTO approval_request_approvers (approval_request_id, step_order, user_id) VALUES ${approvers.map(() => '(?, ?, ?)').join(', ')}`,
      approvers.flatMap((u) => [ar.id, order, u]),
      conn,
    );
    // Moc SLA cua buoc: chi dat khi buoc co thoi han va co hanh dong xu ly qua han
    const sla = step.sla_hours && step.escalation_action && step.escalation_action !== 'none' ? Number(step.sla_hours) : null;
    await execute(
      `UPDATE approval_requests
       SET current_step = ?, step_started_at = NOW(), escalated_at = NULL,
           sla_due_at = ${sla ? 'DATE_ADD(NOW(), INTERVAL ? HOUR)' : 'NULL'}
       WHERE id = ?`,
      sla ? [order, sla, ar.id] : [order, ar.id],
      conn,
    );
    return { step_order: order, approvers };
  }
  return null;
}

async function requesterName(employeeId: number, conn: Queryable): Promise<string> {
  return String((await queryScalar<string>('SELECT full_name FROM employees WHERE id = ?', [employeeId], conn)) ?? '');
}

export async function notifyApprovers(
  approvers: number[],
  type: ApprovalRequestType,
  requestId: number,
  employeeId: number,
  stepName: string,
  conn: Queryable = getPool(),
): Promise<void> {
  const name = await requesterName(employeeId, conn);
  for (const userId of approvers) {
    await notifyUser(
      userId,
      {
        title: `${APPROVAL_REQUEST_TYPE_LABELS[type]} cần bạn duyệt`,
        message: `${name} · ${stepName}`,
        link: approvalLink(type, requestId),
        type: 'approval',
      },
      conn,
    );
  }
  // Nguoi dang duoc uy quyen duyet thay cung nhan thong bao
  const delegates = delegatesOf(approvers, await effectiveDelegations(approvers, conn), type, todayString());
  const notified = new Set(approvers);
  for (const [fromUserId, toUsers] of delegates) {
    const fromName = String((await queryScalar<string>('SELECT full_name FROM users WHERE id = ?', [fromUserId], conn)) ?? '');
    for (const userId of toUsers) {
      if (notified.has(userId)) continue;
      notified.add(userId);
      await notifyUser(
        userId,
        {
          title: `${APPROVAL_REQUEST_TYPE_LABELS[type]} cần bạn duyệt thay`,
          message: `${name} · ${stepName} · ủy quyền từ ${fromName}`,
          link: approvalLink(type, requestId),
          type: 'approval',
        },
        conn,
      );
    }
  }
}

async function notifyRequesterEachStep(conn: Queryable): Promise<boolean> {
  const v = await queryScalar<string>("SELECT setting_value FROM system_settings WHERE setting_key = 'approval.notify_requester_each_step'", [], conn);
  return v === null || v === '1' || v === 'true';
}

export interface StartApprovalOptions {
  /** Gui thong bao cho nguoi duyet (mac dinh co; tat khi khoi tao bu cho don cu) */
  notify?: boolean;
}

/**
 * Khoi tao tien trinh duyet cho 1 don. Idempotent: neu da co thi tra ve trang thai hien tai.
 * Khong bao gio tu duyet: luon co it nhat 1 nguoi duyet (du phong HR / admin).
 */
export async function startApproval(
  type: ApprovalRequestType,
  requestId: number,
  requesterEmployeeId: number,
  attrs: ApprovalAttributes = {},
  conn: Queryable = getPool(),
  options: StartApprovalOptions = {},
): Promise<ApprovalDecisionResult> {
  const existing = await getApprovalRequest(type, requestId, conn);
  if (existing) return progressResult(existing);

  const selected = await selectWorkflow(type, attrs, conn);
  const facts = await loadApprovalFacts(type, requestId, requesterEmployeeId, attrs, conn);
  let snapshot: ApprovalStepSnapshot[] = [
    { step_order: 1, name: 'Quản lý trực tiếp', approver_type: 'direct_manager', role_code: null, user_id: null, allow_self_skip: true },
  ];
  let route: RouteEntry[] | null = null;
  if (selected) {
    // Di so do theo du lieu don -> danh sach buoc duyet phai qua
    const path = resolvePath(selected.graph, facts, (key) => findField(type, key));
    if (!path.error && path.steps.length > 0) {
      snapshot = path.steps.map(nodeToSnapshot);
      route = path.route;
    } else if (selected.steps.length > 0) {
      // So do hong (khong xay ra neu luu qua trinh thiet ke) -> dung ban phan chieu tuyen tinh
      snapshot = selected.steps.map((s) => ({
        step_order: s.step_order,
        name: s.name,
        approver_type: s.approver_type,
        role_code: s.role_code,
        user_id: s.user_id,
        position_id: s.position_id ?? null,
        allow_self_skip: Boolean(s.allow_self_skip),
      }));
    }
  }
  // Danh so lai lien tuc 1..n
  snapshot = snapshot.sort((a, b) => a.step_order - b.step_order).map((s, i) => ({ ...s, step_order: i + 1 }));

  const id = await insertRow(
    'approval_requests',
    {
      request_type: type,
      request_id: requestId,
      workflow_id: selected?.workflow.id ?? null,
      workflow_name: selected?.workflow.name ?? 'Mặc định',
      steps_snapshot: JSON.stringify(snapshot),
      current_step: 1,
      total_steps: snapshot.length,
      requester_employee_id: requesterEmployeeId,
      route_snapshot: route ? JSON.stringify(route) : null,
      facts_snapshot: JSON.stringify(facts),
    },
    conn,
  );
  let ar = (await getApprovalRequest(type, requestId, conn)) as ApprovalRequestRecord;
  let activation = await activateFrom(ar, 1, conn);
  if (!activation) {
    // Moi buoc deu bi bo qua -> them buoc du phong de luon co nguoi duyet
    const fallback: ApprovalStepSnapshot = { ...FALLBACK_STEP, step_order: snapshot.length + 1 };
    await execute('UPDATE approval_requests SET steps_snapshot = ?, total_steps = ? WHERE id = ?', [
      JSON.stringify([...snapshot, fallback]),
      snapshot.length + 1,
      id,
    ], conn);
    ar = (await getApprovalRequest(type, requestId, conn)) as ApprovalRequestRecord;
    activation = await activateFrom(ar, fallback.step_order, conn);
  }
  ar = (await getApprovalRequest(type, requestId, conn)) as ApprovalRequestRecord;
  if (activation && options.notify !== false) {
    const step = ar.steps_snapshot.find((s) => s.step_order === activation.step_order);
    await notifyApprovers(activation.approvers, type, requestId, requesterEmployeeId, step?.name ?? '', conn);
  }
  return progressResult(ar);
}

/** Nut buoc duyet trong so do -> ban chup buoc luu kem don */
function nodeToSnapshot(node: ApprovalNode, index: number): ApprovalStepSnapshot {
  const d = node.data;
  return {
    step_order: index + 1,
    name: d.name,
    approver_type: d.approver_type,
    role_code: d.approver_type === 'role' ? d.role_code : null,
    user_id: d.approver_type === 'specific_user' ? d.user_id : null,
    position_id: d.approver_type === 'position' ? d.position_id : null,
    allow_self_skip: d.allow_self_skip,
    node_id: node.id,
    approval_mode: d.approval_mode,
    sla_hours: d.sla_hours,
    escalation_action: d.escalation_action,
  };
}

function progressResult(ar: ApprovalRequestRecord): ApprovalDecisionResult {
  const step = ar.steps_snapshot.find((s) => s.step_order === ar.current_step);
  return {
    final: ar.status !== 'pending',
    status: ar.status,
    current_step: ar.current_step,
    total_steps: ar.total_steps,
    next_step_name: ar.status === 'pending' ? (step?.name ?? null) : null,
  };
}

// ------------------------------------------------------------------
// Khoi tao bu cho don cu (tao truoc khi co bo may duyet / chen thang vao CSDL)
// ------------------------------------------------------------------

interface LegacyCore {
  employee_id: number;
  status: string;
  days: number | null;
  amount: number | null;
}

/** Bang & cot cua cac loai don thuoc module nay (dung de khoi tao bu) */
const LEGACY_SOURCES: Partial<Record<ApprovalRequestType, { table: string; days: string; amount: string }>> = {
  leave: { table: 'leave_requests', days: 'total_days', amount: 'NULL' },
  overtime: { table: 'overtime_requests', days: 'NULL', amount: 'NULL' },
  attendance_adjustment: { table: 'attendance_adjustments', days: 'NULL', amount: 'NULL' },
  expense_claim: { table: 'expense_claims', days: 'NULL', amount: 'amount' },
  salary_advance: { table: 'salary_advances', days: 'NULL', amount: 'amount' },
  resignation: { table: 'resignation_requests', days: 'NULL', amount: 'NULL' },
  business_trip: { table: 'business_trips', days: 'total_days', amount: 'estimated_cost' },
};

async function loadLegacyCore(type: ApprovalRequestType, id: number, conn: Queryable): Promise<LegacyCore | null> {
  const src = LEGACY_SOURCES[type];
  if (!src) return null;
  return queryOne<LegacyCore>(`SELECT employee_id, status, ${src.days} AS days, ${src.amount} AS amount FROM ${src.table} WHERE id = ?`, [id], conn);
}

/** Tao tien trinh duyet cho cac don dang cho duyet chua co tien trinh (khong gui thong bao) */
export async function backfillPendingApprovals(types: ApprovalRequestType[] = Object.keys(LEGACY_SOURCES) as ApprovalRequestType[]): Promise<number> {
  let count = 0;
  for (const type of types) {
    const src = LEGACY_SOURCES[type];
    if (!src) continue;
    const rows = await query<{ id: number; employee_id: number; days: number | null; amount: number | null }>(
      `SELECT t.id, t.employee_id, ${src.days === 'NULL' ? 'NULL' : `t.${src.days}`} AS days, ${src.amount === 'NULL' ? 'NULL' : `t.${src.amount}`} AS amount
       FROM ${src.table} t
       LEFT JOIN approval_requests ar ON ar.request_type = ? AND ar.request_id = t.id
       WHERE t.status = 'pending' AND ar.id IS NULL
       LIMIT 500`,
      [type],
    ).catch(() => [] as { id: number; employee_id: number; days: number | null; amount: number | null }[]);
    for (const r of rows) {
      await transaction((conn) =>
        startApproval(type, r.id, r.employee_id, { days: r.days === null ? null : Number(r.days), amount: r.amount === null ? null : Number(r.amount) }, conn, {
          notify: false,
        }),
      );
      count++;
    }
  }
  return count;
}

// ------------------------------------------------------------------
// Quyet dinh
// ------------------------------------------------------------------

interface Authority {
  /** User co tham quyen o buoc (nguoi uy quyen neu duyet thay) */
  approverUserId: number;
  viaDelegation: boolean;
  viaOverride: boolean;
  /** Tu dong duyet do qua han SLA (khong co nguoi bam) */
  viaSystem: boolean;
}

/**
 * Tac nhan he thong dung khi tu dong duyet buoc qua han: mang id cua nguoi duyet goc (de ham nghiep vu
 * ghi approver_id hop le) va vai tro admin (qua kiem tra quyen). Danh dau bang WeakSet nen khong the gia mao
 * tu request HTTP (doi tuong phien dang nhap khong bao gio nam trong tap nay).
 */
const SYSTEM_ACTORS = new WeakSet<SessionUser>();

export function createSystemApprover(onBehalfOfUserId: number, label = 'Hệ thống (tự động duyệt quá hạn)'): SessionUser {
  const actor: SessionUser = { id: onBehalfOfUserId, email: '', full_name: label, role: 'admin', role_name: label, employee_id: null };
  SYSTEM_ACTORS.add(actor);
  return actor;
}

async function resolveAuthority(user: SessionUser, ar: ApprovalRequestRecord, conn: Queryable): Promise<Authority | null> {
  if (ar.status !== 'pending') return null;
  if (SYSTEM_ACTORS.has(user)) return { approverUserId: user.id, viaDelegation: false, viaOverride: false, viaSystem: true };
  if (user.employee_id === ar.requester_employee_id && user.role !== 'admin') return null;
  const approvers = await stepApprovers(ar.id, ar.current_step, conn);
  // Che do 'all': nguoi da dong y roi thi khong con quyen o buoc nay
  const approved = await approvedApprovers(ar.id, ar.current_step, conn);
  const mode = currentStepOf(ar)?.approval_mode ?? 'any';
  const pending = mode === 'all' ? approvers.filter((a) => !approved.includes(a)) : approvers;
  const acting = resolveActingApprover(user.id, pending, await effectiveDelegations([user.id], conn), ar.request_type, todayString());
  if (acting !== null) return { approverUserId: acting, viaDelegation: acting !== user.id, viaOverride: false, viaSystem: false };
  if (approved.includes(user.id)) return null;
  if (user.role === 'admin' || can(user.role, APPROVAL_MODULE_OF[ar.request_type], 'manage')) {
    return { approverUserId: user.id, viaDelegation: false, viaOverride: true, viaSystem: false };
  }
  return null;
}

/**
 * Duyet / tu choi buoc hien tai.
 * - Tu choi o bat ky buoc nao -> ket thuc 'rejected'.
 * - Duyet buoc cuoi -> ket thuc 'approved'; con buoc -> chuyen buoc, bao nguoi duyet tiep theo.
 * Nen goi trong transaction cung voi cap nhat trang thai don (truyen conn).
 */
export async function decideApproval(
  type: ApprovalRequestType,
  requestId: number,
  user: SessionUser,
  decision: 'approved' | 'rejected',
  comment: string | null | undefined,
  conn: Queryable = getPool(),
): Promise<ApprovalDecisionResult> {
  let ar = await getApprovalRequest(type, requestId, conn, true);
  if (!ar) {
    const core = await loadLegacyCore(type, requestId, conn);
    if (!core) throw new NotFoundError('Tiến trình duyệt');
    if (core.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
    await startApproval(type, requestId, core.employee_id, { days: core.days, amount: core.amount }, conn, { notify: false });
    ar = (await getApprovalRequest(type, requestId, conn, true)) as ApprovalRequestRecord;
  }
  if (ar.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
  if (user.employee_id === ar.requester_employee_id && user.role !== 'admin') {
    throw new ForbiddenError('Không thể tự phê duyệt đơn của chính mình');
  }
  const authority = await resolveAuthority(user, ar, conn);
  if (!authority) throw new ForbiddenError('Bạn không phải người duyệt ở bước hiện tại của đơn này');

  const step = currentStepOf(ar);
  const prefix = authority.viaSystem
    ? `[Tự động duyệt do quá hạn ${step?.sla_hours ?? ''} giờ] `
    : authority.viaOverride
      ? '[Duyệt thay bằng quyền quản trị] '
      : '';
  const note = prefix + (comment ?? '');
  await insertRow(
    'approval_actions',
    {
      approval_request_id: ar.id,
      step_order: ar.current_step,
      approver_user_id: authority.approverUserId,
      acted_by_user_id: authority.viaSystem ? null : user.id,
      action: decision,
      comment: note.trim() ? note.trim().slice(0, 500) : null,
    },
    conn,
  );

  if (decision === 'rejected') {
    await execute("UPDATE approval_requests SET status = 'rejected', completed_at = NOW() WHERE id = ?", [ar.id], conn);
    return { final: true, status: 'rejected', current_step: ar.current_step, total_steps: ar.total_steps, next_step_name: null };
  }

  // Che do 'all': chua du moi nguoi dong y -> giu nguyen buoc (quan tri / he thong duyet thay thi hoan tat ngay)
  if (!authority.viaOverride && !authority.viaSystem && step?.approval_mode === 'all') {
    const rows = await stepApproverRows(ar.id, ar.current_step, conn);
    const complete = isApprovalStepComplete(
      'all',
      rows.filter((r) => !r.added_by_escalation).map((r) => r.user_id),
      await approvedApprovers(ar.id, ar.current_step, conn),
      rows.filter((r) => r.added_by_escalation).map((r) => r.user_id),
    );
    if (!complete) {
      return { final: false, status: 'pending', current_step: ar.current_step, total_steps: ar.total_steps, next_step_name: step.name };
    }
  }

  const next = ar.current_step < ar.total_steps ? await activateFrom(ar, ar.current_step + 1, conn) : null;
  if (!next) {
    await execute("UPDATE approval_requests SET status = 'approved', completed_at = NOW() WHERE id = ?", [ar.id], conn);
    return { final: true, status: 'approved', current_step: ar.current_step, total_steps: ar.total_steps, next_step_name: null };
  }

  const stepName = ar.steps_snapshot.find((s) => s.step_order === next.step_order)?.name ?? '';
  await notifyApprovers(next.approvers, type, requestId, ar.requester_employee_id, stepName, conn);
  if (await notifyRequesterEachStep(conn)) {
    await notifyEmployee(
      ar.requester_employee_id,
      {
        title: `${APPROVAL_REQUEST_TYPE_LABELS[type]}: đã qua bước ${ar.current_step}/${ar.total_steps}`,
        message: `Đơn đang chờ bước ${next.step_order}/${ar.total_steps}: ${stepName}`,
        link: approvalLink(type, requestId),
        type: 'info',
      },
      conn,
    );
  }
  return { final: false, status: 'pending', current_step: next.step_order, total_steps: ar.total_steps, next_step_name: stepName };
}

/** Huy tien trinh duyet khi don bi huy */
export async function cancelApproval(type: ApprovalRequestType, requestId: number, conn: Queryable = getPool()): Promise<void> {
  await execute(
    "UPDATE approval_requests SET status = 'cancelled', completed_at = NOW() WHERE request_type = ? AND request_id = ? AND status = 'pending'",
    [type, requestId],
    conn,
  );
}

/** Nguoi dung co duoc quyet dinh buoc hien tai cua don nay khong */
export async function canUserDecide(user: SessionUser, type: ApprovalRequestType, requestId: number): Promise<boolean> {
  const ar = await getApprovalRequest(type, requestId);
  if (!ar) {
    const core = await loadLegacyCore(type, requestId, getPool());
    if (!core || core.status !== 'pending') return false;
    await backfillPendingApprovals([type]);
    return canUserDecide(user, type, requestId);
  }
  return (await resolveAuthority(user, ar, getPool())) !== null;
}

/** Tap id cac don ma nguoi dung duoc duyet ngay (de hien nut Duyet tren danh sach) */
export async function getDecidableRequestIds(user: SessionUser, type: ApprovalRequestType, ids: number[]): Promise<Set<number>> {
  const result = new Set<number>();
  if (ids.length === 0) return result;
  await backfillPendingApprovals([type]);
  const rows = await query<ApprovalRequestRecord & { steps_snapshot: ApprovalStepSnapshot[] | string }>(
    `SELECT * FROM approval_requests WHERE request_type = ? AND status = 'pending' AND request_id IN (${ids.map(() => '?').join(',')})`,
    [type, ...ids],
  );
  for (const row of rows) {
    if (await resolveAuthority(user, normalize(row), getPool())) result.add(row.request_id);
  }
  return result;
}

/** Tien trinh tom tat theo id don (cho cot "Tiến trình" trong danh sach) */
export async function getApprovalProgressMap(type: ApprovalRequestType, ids: number[]): Promise<Map<number, ApprovalProgress>> {
  const map = new Map<number, ApprovalProgress>();
  if (ids.length === 0) return map;
  const rows = await query<ApprovalRequestRecord & { steps_snapshot: ApprovalStepSnapshot[] | string }>(
    `SELECT * FROM approval_requests WHERE request_type = ? AND request_id IN (${ids.map(() => '?').join(',')})`,
    [type, ...ids],
  );
  const records = rows.map(normalize);
  // Buoc che do 'all' dang cho: dem so nguoi da duyet / tong so nguoi duyet goc
  const allMode = records.filter((ar) => ar.status === 'pending' && currentStepOf(ar)?.approval_mode === 'all');
  const counts = new Map<number, { approvers: number; approved: number }>();
  if (allMode.length) {
    const marks = allMode.map(() => '?').join(',');
    const ids = allMode.map((ar) => ar.id);
    const [approverRows, approvedRows] = await Promise.all([
      query<{ id: number; n: number }>(
        `SELECT ap.approval_request_id AS id, COUNT(*) AS n FROM approval_request_approvers ap
         JOIN approval_requests ar ON ar.id = ap.approval_request_id AND ap.step_order = ar.current_step
         WHERE ap.added_by_escalation = 0 AND ar.id IN (${marks}) GROUP BY ap.approval_request_id`,
        ids,
      ),
      query<{ id: number; n: number }>(
        `SELECT a.approval_request_id AS id, COUNT(DISTINCT a.approver_user_id) AS n FROM approval_actions a
         JOIN approval_requests ar ON ar.id = a.approval_request_id AND a.step_order = ar.current_step
         WHERE a.action = 'approved' AND ar.id IN (${marks}) GROUP BY a.approval_request_id`,
        ids,
      ),
    ]);
    for (const ar of allMode) {
      counts.set(ar.id, {
        approvers: Number(approverRows.find((r) => r.id === ar.id)?.n ?? 0),
        approved: Number(approvedRows.find((r) => r.id === ar.id)?.n ?? 0),
      });
    }
  }
  for (const ar of records) {
    const step = currentStepOf(ar);
    const c = counts.get(ar.id);
    map.set(ar.request_id, {
      status: ar.status,
      current_step: ar.current_step,
      total_steps: ar.total_steps,
      step_name: step?.name ?? null,
      approval_mode: step?.approval_mode ?? 'any',
      ...(c ? { approver_count: c.approvers, approved_count: c.approved } : {}),
    });
  }
  return map;
}

/** Dong thoi gian duyet cua 1 don */
export async function getApprovalTrail(type: ApprovalRequestType, requestId: number): Promise<ApprovalTrail> {
  const ar = await getApprovalRequest(type, requestId);
  if (!ar) return { request: null, steps: [] };
  const [actions, approvers] = await Promise.all([
    query<{
      step_order: number;
      action: 'approved' | 'rejected' | 'skipped' | 'escalated';
      comment: string | null;
      acted_at: string;
      approver_user_id: number | null;
      acted_by_user_id: number | null;
      acted_by_name: string | null;
      approver_name: string | null;
    }>(
      `SELECT a.step_order, a.action, a.comment, a.acted_at, a.approver_user_id, a.acted_by_user_id,
         ub.full_name AS acted_by_name, ua.full_name AS approver_name
       FROM approval_actions a
       LEFT JOIN users ub ON ub.id = a.acted_by_user_id
       LEFT JOIN users ua ON ua.id = a.approver_user_id
       WHERE a.approval_request_id = ? ORDER BY a.id`,
      [ar.id],
    ),
    query<{ step_order: number; full_name: string }>(
      `SELECT ap.step_order, u.full_name FROM approval_request_approvers ap JOIN users u ON u.id = ap.user_id
       WHERE ap.approval_request_id = ? ORDER BY u.full_name`,
      [ar.id],
    ),
  ]);
  const steps: ApprovalTrailStep[] = ar.steps_snapshot
    .sort((a, b) => a.step_order - b.step_order)
    .map((s) => {
      const stepActions = actions.filter((a) => a.step_order === s.step_order);
      const decisions = stepActions.filter((a) => a.action !== 'escalated');
      const approvals = decisions.filter((a) => a.action === 'approved');
      const rejected = decisions.find((a) => a.action === 'rejected');
      const skipped = decisions.find((a) => a.action === 'skipped');
      const passed = s.step_order < ar.current_step || (s.step_order === ar.current_step && ar.status === 'approved');
      // Hanh dong tieu bieu cua buoc: tu choi > nguoi duyet cuoi cung > bo qua
      const act = rejected ?? (approvals.length ? approvals[approvals.length - 1] : skipped);
      let status: ApprovalTrailStep['status'];
      if (rejected) status = 'rejected';
      else if (skipped && approvals.length === 0) status = 'skipped';
      else if (approvals.length && passed) status = 'approved';
      else if (ar.status === 'pending' && s.step_order === ar.current_step) status = 'current';
      else if (ar.status === 'cancelled' && s.step_order >= ar.current_step) status = 'cancelled';
      else if (approvals.length) status = 'approved';
      else status = 'waiting';
      const actorName = (a: (typeof actions)[number]): string => a.acted_by_name ?? 'Hệ thống';
      return {
        step_order: s.step_order,
        name: s.name,
        status,
        approver_names: approvers.filter((a) => a.step_order === s.step_order).map((a) => a.full_name),
        acted_by_name: act ? actorName(act) : null,
        on_behalf_of_name:
          act && act.approver_user_id && act.approver_user_id !== act.acted_by_user_id ? act.approver_name : null,
        comment: act?.comment ?? null,
        acted_at: act?.acted_at ?? null,
        approval_mode: s.approval_mode ?? 'any',
        approved_names: approvals.map((a) =>
          a.approver_user_id && a.approver_user_id !== a.acted_by_user_id ? `${actorName(a)} (thay ${a.approver_name ?? ''})` : actorName(a),
        ),
        escalation_notes: stepActions.filter((a) => a.action === 'escalated').map((a) => a.comment ?? 'Quá hạn xử lý'),
      };
    });
  return { request: ar, steps, route: ar.route_snapshot ?? undefined };
}

// ------------------------------------------------------------------
// Hop duyet
// ------------------------------------------------------------------

interface SummaryRow {
  id: number;
  title: string;
  employee_name: string;
  employee_code: string;
  department_name: string | null;
  summary: string;
  amount: number | null;
  start_date: string | null;
  end_date: string | null;
}

const EMP_JOIN = `JOIN employees e ON e.id = t.employee_id LEFT JOIN departments d ON d.id = e.department_id`;
const EMP_COLS = `e.full_name AS employee_name, e.employee_code, d.name AS department_name`;

/** SQL lay tom tat cho tung loai don (id IN (...)) */
const SUMMARY_SQL: Partial<Record<ApprovalRequestType, string>> = {
  leave: `SELECT t.id, lt.name AS title, ${EMP_COLS},
            CONCAT(t.total_days, ' ngày · ', t.reason) AS summary, NULL AS amount, t.start_date, t.end_date
          FROM leave_requests t ${EMP_JOIN} JOIN leave_types lt ON lt.id = t.leave_type_id`,
  overtime: `SELECT t.id, CONCAT('Làm thêm ', t.hours, ' giờ') AS title, ${EMP_COLS},
            CONCAT(TIME_FORMAT(t.start_time, '%H:%i'), '–', TIME_FORMAT(t.end_time, '%H:%i'), ' · ', t.reason) AS summary,
            NULL AS amount, t.work_date AS start_date, t.work_date AS end_date
          FROM overtime_requests t ${EMP_JOIN}`,
  attendance_adjustment: `SELECT t.id, 'Giải trình chấm công' AS title, ${EMP_COLS}, t.reason AS summary, NULL AS amount,
            t.work_date AS start_date, t.work_date AS end_date
          FROM attendance_adjustments t ${EMP_JOIN}`,
  expense_claim: `SELECT t.id, t.title, ${EMP_COLS}, CONCAT(t.claim_no, ' · ', cat.name) AS summary, t.amount,
            t.expense_date AS start_date, t.expense_date AS end_date
          FROM expense_claims t ${EMP_JOIN} JOIN expense_categories cat ON cat.id = t.category_id`,
  salary_advance: `SELECT t.id, 'Tạm ứng lương' AS title, ${EMP_COLS}, t.reason AS summary, t.amount,
            t.request_date AS start_date, t.request_date AS end_date
          FROM salary_advances t ${EMP_JOIN}`,
  resignation: `SELECT t.id, 'Đơn nghỉ việc' AS title, ${EMP_COLS}, t.reason AS summary, NULL AS amount,
            t.submitted_date AS start_date, t.expected_last_day AS end_date
          FROM resignation_requests t ${EMP_JOIN}`,
  business_trip: `SELECT t.id, CONCAT('Công tác: ', t.destination) AS title, ${EMP_COLS},
            CONCAT(t.total_days, ' ngày · ', t.purpose) AS summary, t.estimated_cost AS amount, t.start_date, t.end_date
          FROM business_trips t ${EMP_JOIN}`,
};

async function loadSummaries(type: ApprovalRequestType, ids: number[]): Promise<Map<number, SummaryRow>> {
  const sql = SUMMARY_SQL[type];
  const map = new Map<number, SummaryRow>();
  if (!sql || ids.length === 0) return map;
  const rows = await query<SummaryRow>(`${sql} WHERE t.id IN (${ids.map(() => '?').join(',')})`, ids).catch(() => [] as SummaryRow[]);
  for (const r of rows) map.set(r.id, r);
  return map;
}

export interface InboxFilter {
  request_type?: string;
  search?: string;
}

/** Hop duyet: cac don dang cho chinh nguoi dung (hoac nguoi da uy quyen cho ho) duyet */
export async function getPendingForUser(user: SessionUser, filter: InboxFilter = {}): Promise<ApprovalInboxItem[]> {
  await backfillPendingApprovals();
  const delegators = await delegatorsFor(user.id, null, getPool());
  const approverIds = [user.id, ...delegators.keys()];
  const rows = await query<
    ApprovalRequestRecord & { steps_snapshot: ApprovalStepSnapshot[] | string; approver_user_id: number; delegator_name: string | null }
  >(
    `SELECT ar.*, ap.user_id AS approver_user_id, u.full_name AS delegator_name
     FROM approval_requests ar
     JOIN approval_request_approvers ap ON ap.approval_request_id = ar.id AND ap.step_order = ar.current_step
     JOIN users u ON u.id = ap.user_id
     WHERE ar.status = 'pending' AND ap.user_id IN (${approverIds.map(() => '?').join(',')})
       AND NOT EXISTS (
         SELECT 1 FROM approval_actions aa
         WHERE aa.approval_request_id = ar.id AND aa.step_order = ar.current_step
           AND aa.action = 'approved' AND aa.approver_user_id = ap.user_id
       )
     ORDER BY ar.submitted_at ASC`,
    approverIds,
  );
  // Gop theo tien trinh, uu tien chinh minh la nguoi duyet (khong phai duyet thay)
  const byRequest = new Map<number, { ar: ApprovalRequestRecord; delegatedFrom: string | null }>();
  for (const raw of rows) {
    const ar = normalize(raw);
    if (ar.requester_employee_id === user.employee_id) continue;
    if (filter.request_type && ar.request_type !== filter.request_type) continue;
    const isSelf = raw.approver_user_id === user.id;
    if (!isSelf) {
      const types = delegators.get(raw.approver_user_id);
      if (types && !types.includes(ar.request_type)) continue;
    }
    const prev = byRequest.get(ar.id);
    if (!prev || (prev.delegatedFrom && isSelf)) byRequest.set(ar.id, { ar, delegatedFrom: isSelf ? null : raw.delegator_name });
  }

  const byType = new Map<ApprovalRequestType, number[]>();
  for (const { ar } of byRequest.values()) byType.set(ar.request_type, [...(byType.get(ar.request_type) ?? []), ar.request_id]);
  const summaries = new Map<string, SummaryRow>();
  for (const [type, ids] of byType) {
    for (const [id, row] of await loadSummaries(type, ids)) summaries.set(`${type}:${id}`, row);
  }
  const fallbackNames = new Map<number, { full_name: string; employee_code: string }>();
  const needNames = [...byRequest.values()].filter(({ ar }) => !summaries.has(`${ar.request_type}:${ar.request_id}`)).map(({ ar }) => ar.requester_employee_id);
  if (needNames.length) {
    for (const e of await query<{ id: number; full_name: string; employee_code: string }>(
      `SELECT id, full_name, employee_code FROM employees WHERE id IN (${needNames.map(() => '?').join(',')})`,
      needNames,
    )) {
      fallbackNames.set(e.id, e);
    }
  }

  const items: ApprovalInboxItem[] = [];
  for (const { ar, delegatedFrom } of byRequest.values()) {
    const s = summaries.get(`${ar.request_type}:${ar.request_id}`);
    const emp = fallbackNames.get(ar.requester_employee_id);
    const item: ApprovalInboxItem = {
      approval_request_id: ar.id,
      request_type: ar.request_type,
      request_id: ar.request_id,
      title: s?.title ?? APPROVAL_REQUEST_TYPE_LABELS[ar.request_type],
      employee_name: s?.employee_name ?? emp?.full_name ?? '',
      employee_code: s?.employee_code ?? emp?.employee_code ?? '',
      department_name: s?.department_name ?? null,
      summary: s?.summary ?? '',
      amount: s?.amount === null || s?.amount === undefined ? null : Number(s.amount),
      start_date: s?.start_date ?? null,
      end_date: s?.end_date ?? null,
      submitted_at: ar.submitted_at,
      current_step: ar.current_step,
      total_steps: ar.total_steps,
      step_name: ar.steps_snapshot.find((x) => x.step_order === ar.current_step)?.name ?? '',
      link: approvalLink(ar.request_type, ar.request_id),
      delegated_from: delegatedFrom,
    };
    if (filter.search) {
      const term = filter.search.toLowerCase();
      if (![item.title, item.employee_name, item.employee_code, item.summary].some((v) => v.toLowerCase().includes(term))) continue;
    }
    items.push(item);
  }
  return items;
}

/** So don dang cho nguoi dung duyet (cho badge / dashboard) */
export async function countPendingForUser(user: SessionUser): Promise<number> {
  return (await getPendingForUser(user)).length;
}

// ------------------------------------------------------------------
// Qua han SLA (duoc goi tu approval-escalation.service.ts)
// ------------------------------------------------------------------

/** Tien trinh dang cho co buoc hien tai da qua han va chua duoc xu ly qua han */
export async function listOverdueApprovals(limit = 200): Promise<ApprovalRequestRecord[]> {
  const rows = await query<ApprovalRequestRecord & { steps_snapshot: ApprovalStepSnapshot[] | string }>(
    `SELECT * FROM approval_requests
     WHERE status = 'pending' AND sla_due_at IS NOT NULL AND sla_due_at <= NOW() AND escalated_at IS NULL
     ORDER BY sla_due_at LIMIT ?`,
    [limit],
  );
  return rows.map(normalize);
}

/**
 * "Nhan" viec xu ly qua han cho buoc hien tai (chong xu ly trung khi tac vu chay chong nhau):
 * chi 1 lan cap nhat thanh cong khi buoc van la buoc do va chua duoc danh dau.
 */
export async function claimEscalation(ar: ApprovalRequestRecord, conn: Queryable = getPool()): Promise<boolean> {
  const res = await execute(
    `UPDATE approval_requests SET escalated_at = NOW()
     WHERE id = ? AND status = 'pending' AND current_step = ? AND escalated_at IS NULL`,
    [ar.id, ar.current_step],
    conn,
  );
  return res.affectedRows === 1;
}

/** Ghi nhat ky qua han vao dong thoi gian duyet */
export async function logEscalation(ar: ApprovalRequestRecord, comment: string, conn: Queryable = getPool()): Promise<void> {
  await insertRow(
    'approval_actions',
    { approval_request_id: ar.id, step_order: ar.current_step, approver_user_id: null, acted_by_user_id: null, action: 'escalated', comment: comment.slice(0, 500) },
    conn,
  );
}

/** Nguoi duyet goc cua buoc hien tai chua dong y (doi tuong can nhac / chuyen cap tren) */
export async function pendingApproversOf(ar: ApprovalRequestRecord, conn: Queryable = getPool()): Promise<number[]> {
  const [rows, approved] = await Promise.all([stepApproverRows(ar.id, ar.current_step, conn), approvedApprovers(ar.id, ar.current_step, conn)]);
  return rows.filter((r) => !approved.includes(r.user_id)).map((r) => r.user_id);
}

/**
 * Chuyen cap tren: them quan ly truc tiep cua nhung nguoi duyet chua xu ly vao danh sach nguoi duyet buoc hien tai
 * (danh dau added_by_escalation). Tra ve danh sach user moi duoc them (rong neu khong tim thay cap tren).
 */
export async function addEscalationApprovers(ar: ApprovalRequestRecord, conn: Queryable = getPool()): Promise<{ id: number; full_name: string }[]> {
  const pending = await pendingApproversOf(ar, conn);
  if (pending.length === 0) return [];
  const existing = await stepApprovers(ar.id, ar.current_step, conn);
  const own = await usersOfEmployee(ar.requester_employee_id, conn);
  const managers = await query<{ id: number; full_name: string }>(
    `SELECT DISTINCT mu.id, mu.full_name
     FROM users u
     JOIN employees e ON e.id = u.employee_id
     JOIN users mu ON mu.employee_id = e.manager_id AND mu.is_active = 1
     WHERE u.id IN (${pending.map(() => '?').join(',')})`,
    pending,
    conn,
  );
  const added = managers.filter((m) => !existing.includes(m.id) && !own.includes(m.id));
  if (added.length) {
    await execute(
      `INSERT INTO approval_request_approvers (approval_request_id, step_order, user_id, added_by_escalation)
       VALUES ${added.map(() => '(?, ?, ?, 1)').join(', ')}`,
      added.flatMap((m) => [ar.id, ar.current_step, m.id]),
      conn,
    );
  }
  return added;
}
