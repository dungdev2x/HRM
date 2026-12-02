import 'server-only';
import { execute, insertRow, paginate, query, queryOne, transaction, WhereBuilder, type Queryable } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { toDateTimeString, todayString } from '@/lib/format';
import { notifyRoles, notifyUser, notifyUsersWithPermission, type NotifyInput } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { Paginated, SelectOption, SessionUser } from '@/types';
import {
  PROCESS_INSTANCE_STATUSES,
  type ProcessInstance,
  type ProcessInstanceDetail,
  type ProcessInstanceListItem,
  type ProcessInstanceStep,
  type ProcessInstanceStepWithNames,
  type ProcessTemplate,
  type ProcessTemplateStepWithNames,
  type ProcessTemplateWithSteps,
} from '@/types/process';
import type { ProcessStartInput, ProcessStepActionInput, ProcessStepInput, ProcessTemplateInput } from '@/validations/process';

/* ------------------------------------------------------------------ */
/* Tien ich                                                            */
/* ------------------------------------------------------------------ */

/** Cong n ngay vao 'YYYY-MM-DD' */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Han tung buoc = ngay bat dau + tong thoi han cac buoc tu dau den buoc do */
export function computeStepDueDates(startDate: string, durations: number[]): string[] {
  let acc = 0;
  return durations.map((d) => {
    acc += Math.max(0, Number(d) || 0);
    return addDays(startDate, acc);
  });
}

/** Quan tri quy trinh: cau hinh mau, xem va xu ly moi phieu */
export function isProcessManager(user: SessionUser): boolean {
  return can(user.role, 'processes', 'manage');
}

function bool<T extends { is_required?: unknown; is_active?: unknown }>(row: T): T {
  const out = { ...row } as Record<string, unknown>;
  if ('is_required' in out) out.is_required = Boolean(Number(out.is_required));
  if ('is_active' in out) out.is_active = Boolean(Number(out.is_active));
  return out as T;
}

/* ------------------------------------------------------------------ */
/* Mau quy trinh                                                       */
/* ------------------------------------------------------------------ */

const SELECT_TEMPLATE_STEPS = `
  SELECT s.*, r.name AS role_name, u.full_name AS user_name
  FROM process_template_steps s
  LEFT JOIN roles r ON r.code = s.assignee_role
  LEFT JOIN users u ON u.id = s.assignee_user_id`;

/** Danh sach mau quy trinh kem buoc (activeOnly: chi mau dang dung) */
export async function listProcessTemplates(opts: { activeOnly?: boolean; search?: string; category?: string } = {}): Promise<ProcessTemplateWithSteps[]> {
  const w = new WhereBuilder();
  if (opts.activeOnly) w.raw('t.is_active = 1');
  w.like(['t.name', 't.code', 't.description'], opts.search);
  w.add('t.category = ?', opts.category);
  const templates = await query<ProcessTemplateWithSteps>(
    `SELECT t.*, cu.full_name AS created_by_name,
       (SELECT COUNT(*) FROM process_instances i WHERE i.template_id = t.id) AS instance_count,
       (SELECT COUNT(*) FROM process_instances i WHERE i.template_id = t.id AND i.status = 'in_progress') AS running_count
     FROM process_templates t
     LEFT JOIN users cu ON cu.id = t.created_by
     ${w.sql()}
     ORDER BY t.is_active DESC, FIELD(t.category, 'hr', 'admin', 'finance', 'it', 'other'), t.name`,
    w.params,
  );
  if (templates.length === 0) return [];
  const steps = await query<ProcessTemplateStepWithNames>(
    `${SELECT_TEMPLATE_STEPS} WHERE s.template_id IN (${templates.map(() => '?').join(',')}) ORDER BY s.template_id, s.sort_order`,
    templates.map((t) => t.id),
  );
  return templates.map((t) => ({
    ...bool(t),
    instance_count: Number(t.instance_count),
    running_count: Number(t.running_count),
    steps: steps.filter((s) => s.template_id === t.id).map(bool),
  }));
}

export async function getProcessTemplate(id: number): Promise<ProcessTemplateWithSteps> {
  const t = await queryOne<ProcessTemplateWithSteps>(
    `SELECT t.*, cu.full_name AS created_by_name,
       (SELECT COUNT(*) FROM process_instances i WHERE i.template_id = t.id) AS instance_count,
       (SELECT COUNT(*) FROM process_instances i WHERE i.template_id = t.id AND i.status = 'in_progress') AS running_count
     FROM process_templates t LEFT JOIN users cu ON cu.id = t.created_by WHERE t.id = ?`,
    [id],
  );
  if (!t) throw new NotFoundError('Mẫu quy trình');
  const steps = await query<ProcessTemplateStepWithNames>(`${SELECT_TEMPLATE_STEPS} WHERE s.template_id = ? ORDER BY s.sort_order`, [id]);
  return { ...bool(t), instance_count: Number(t.instance_count), running_count: Number(t.running_count), steps: steps.map(bool) };
}

/** Lua chon mau dang dung co it nhat 1 buoc (o chon khi khoi tao phieu) */
export async function processTemplateOptions(): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string; n: number }>(
    `SELECT t.id, t.name, (SELECT COUNT(*) FROM process_template_steps s WHERE s.template_id = t.id) AS n
     FROM process_templates t WHERE t.is_active = 1 ORDER BY t.name`,
  );
  return rows.filter((r) => Number(r.n) > 0).map((r) => ({ value: r.id, label: r.name }));
}

/** Tat ca mau (ke ca ngung dung) cho bo loc danh sach phieu */
export async function processTemplateFilterOptions(): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string }>('SELECT id, name FROM process_templates ORDER BY name');
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

async function validateStepRefs(steps: ProcessStepInput[], conn: Queryable): Promise<void> {
  const roles = Array.from(new Set(steps.map((s) => s.assignee_role).filter((r): r is string => !!r)));
  if (roles.length) {
    const found = await query<{ code: string }>(`SELECT code FROM roles WHERE code IN (${roles.map(() => '?').join(',')})`, roles, conn);
    const missing = roles.filter((r) => !found.some((f) => f.code === r));
    if (missing.length) throw new AppError(`Vai trò không tồn tại: ${missing.join(', ')}`, 422);
  }
  const users = Array.from(new Set(steps.map((s) => s.assignee_user_id).filter((u): u is number => !!u)));
  if (users.length) {
    const found = await query<{ id: number }>(`SELECT id FROM users WHERE id IN (${users.map(() => '?').join(',')})`, users, conn);
    if (found.length !== users.length) throw new AppError('Người phụ trách được chọn không tồn tại', 422);
  }
}

async function insertTemplateSteps(templateId: number, steps: ProcessStepInput[], conn: Queryable): Promise<void> {
  let order = 0;
  for (const s of steps) {
    order += 1;
    await insertRow(
      'process_template_steps',
      {
        template_id: templateId,
        sort_order: order,
        name: s.name,
        description: s.description,
        checklist: s.checklist,
        step_type: s.step_type,
        assignee_type: s.assignee_type,
        assignee_role: s.assignee_role,
        assignee_user_id: s.assignee_user_id,
        duration_days: s.duration_days,
        is_required: s.is_required ? 1 : 0,
      },
      conn,
    );
  }
}

export async function createProcessTemplate(user: SessionUser, input: ProcessTemplateInput): Promise<number> {
  return transaction(async (conn) => {
    await validateStepRefs(input.steps, conn);
    const id = await insertRow(
      'process_templates',
      {
        code: input.code,
        name: input.name,
        category: input.category,
        description: input.description,
        color: input.color,
        is_active: input.is_active ? 1 : 0,
        created_by: user.id,
        updated_by: user.id,
      },
      conn,
    );
    await insertTemplateSteps(id, input.steps, conn);
    return id;
  });
}

/** Cap nhat mau: thay toan bo danh sach buoc. Phieu dang chay giu ban chup cu. */
export async function updateProcessTemplate(id: number, user: SessionUser, input: ProcessTemplateInput): Promise<void> {
  await transaction(async (conn) => {
    const exists = await queryOne<{ id: number }>('SELECT id FROM process_templates WHERE id = ? FOR UPDATE', [id], conn);
    if (!exists) throw new NotFoundError('Mẫu quy trình');
    await validateStepRefs(input.steps, conn);
    await execute(
      'UPDATE process_templates SET code = ?, name = ?, category = ?, description = ?, color = ?, is_active = ?, updated_by = ? WHERE id = ?',
      [input.code, input.name, input.category, input.description, input.color, input.is_active ? 1 : 0, user.id, id],
      conn,
    );
    await execute('DELETE FROM process_template_steps WHERE template_id = ?', [id], conn);
    await insertTemplateSteps(id, input.steps, conn);
  });
}

/** Xoa mau: cac phieu da tao van giu nguyen (ten mau va cac buoc da duoc chup lai) */
export async function deleteProcessTemplate(id: number): Promise<ProcessTemplate> {
  const t = await queryOne<ProcessTemplate>('SELECT * FROM process_templates WHERE id = ?', [id]);
  if (!t) throw new NotFoundError('Mẫu quy trình');
  await execute('DELETE FROM process_templates WHERE id = ?', [id]);
  return t;
}

/* ------------------------------------------------------------------ */
/* Xac dinh nguoi phu trach                                            */
/* ------------------------------------------------------------------ */

interface AssignContext {
  requesterUserId: number;
  requesterEmployeeId: number | null;
  subjectEmployeeId: number | null;
}

async function userOfEmployee(employeeId: number | null | undefined, conn: Queryable): Promise<number | null> {
  if (!employeeId) return null;
  const u = await queryOne<{ id: number }>('SELECT id FROM users WHERE employee_id = ? AND is_active = 1 ORDER BY id LIMIT 1', [employeeId], conn);
  return u?.id ?? null;
}

/**
 * Nguoi phu trach 1 buoc tai thoi diem khoi tao phieu.
 * - role: nguoi dung dang hoat dong dau tien cua vai tro (moi thanh vien vai tro van xu ly duoc)
 * - subject_manager / department_head: theo nhan vien lien quan, khong co thi theo nguoi khoi tao
 * Khong xac dinh duoc -> NULL (quan tri quy trinh xu ly thay)
 */
async function resolveAssignee(
  step: { assignee_type: string; assignee_role: string | null; assignee_user_id: number | null },
  ctx: AssignContext,
  conn: Queryable,
): Promise<number | null> {
  const baseEmployee = ctx.subjectEmployeeId ?? ctx.requesterEmployeeId;
  switch (step.assignee_type) {
    case 'role': {
      const u = await queryOne<{ id: number }>('SELECT id FROM users WHERE role = ? AND is_active = 1 ORDER BY id LIMIT 1', [step.assignee_role ?? ''], conn);
      return u?.id ?? null;
    }
    case 'user': {
      const u = await queryOne<{ id: number }>('SELECT id FROM users WHERE id = ? AND is_active = 1', [step.assignee_user_id ?? 0], conn);
      return u?.id ?? null;
    }
    case 'requester':
      return ctx.requesterUserId;
    case 'subject_manager': {
      if (!baseEmployee) return null;
      const e = await queryOne<{ manager_id: number | null }>('SELECT manager_id FROM employees WHERE id = ?', [baseEmployee], conn);
      return userOfEmployee(e?.manager_id, conn);
    }
    case 'department_head': {
      if (!baseEmployee) return null;
      const e = await queryOne<{ head_id: number | null; manager_id: number | null }>(
        'SELECT d.manager_id AS head_id, e.manager_id FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ?',
        [baseEmployee],
        conn,
      );
      // Nhan vien chinh la truong phong -> chuyen len quan ly truc tiep
      const head = e?.head_id && e.head_id !== baseEmployee ? e.head_id : e?.manager_id;
      return userOfEmployee(head, conn);
    }
    default:
      return null;
  }
}

/** Gui thong bao cho nguoi phu trach khi buoc bat dau */
async function notifyStepActive(
  instance: { id: number; title: string },
  step: { name: string; step_type: string; assignee_type: string; assignee_role: string | null; assignee_user_id: number | null; due_date: string | null },
  conn: Queryable,
): Promise<void> {
  const input: NotifyInput = {
    title: step.step_type === 'approval' ? `Quy trình cần bạn phê duyệt: ${step.name}` : `Quy trình cần bạn xử lý: ${step.name}`,
    message: `${instance.title}${step.due_date ? `\nHạn xử lý: ${step.due_date.split('-').reverse().join('/')}` : ''}`,
    link: `/processes/${instance.id}`,
    type: step.step_type === 'approval' ? 'approval' : 'info',
  };
  if (step.assignee_type === 'role' && step.assignee_role) await notifyRoles([step.assignee_role], input, conn);
  else if (step.assignee_user_id) await notifyUser(step.assignee_user_id, input, conn);
  else await notifyUsersWithPermission('processes', 'manage', { ...input, message: `${input.message}\nChưa xác định được người phụ trách bước này.` }, conn);
}

/* ------------------------------------------------------------------ */
/* Phieu quy trinh                                                     */
/* ------------------------------------------------------------------ */

/** Khoi tao phieu tu mau: chup lai cac buoc, xac dinh nguoi phu trach va han tung buoc */
export async function startProcessInstance(user: SessionUser, input: ProcessStartInput): Promise<number> {
  return transaction(async (conn) => {
    const t = await queryOne<ProcessTemplate>('SELECT * FROM process_templates WHERE id = ?', [input.template_id], conn);
    if (!t) throw new NotFoundError('Mẫu quy trình');
    if (!Number(t.is_active)) throw new AppError('Mẫu quy trình đã ngừng sử dụng', 422);
    const steps = await query<ProcessTemplateStepWithNames>('SELECT * FROM process_template_steps WHERE template_id = ? ORDER BY sort_order', [t.id], conn);
    if (steps.length === 0) throw new AppError('Mẫu quy trình chưa có bước nào', 422);

    let subjectName: string | null = null;
    if (input.subject_employee_id) {
      const e = await queryOne<{ full_name: string }>('SELECT full_name FROM employees WHERE id = ? AND deleted_at IS NULL', [input.subject_employee_id], conn);
      if (!e) throw new AppError('Nhân viên liên quan không tồn tại', 422);
      subjectName = e.full_name;
    }

    const start = todayString();
    const dues = computeStepDueDates(start, steps.map((s) => s.duration_days));
    const title = input.title ?? `${t.name}${subjectName ? ` - ${subjectName}` : ''}`;
    const instanceId = await insertRow(
      'process_instances',
      {
        template_id: t.id,
        template_name: t.name,
        category: t.category,
        color: t.color,
        title,
        subject_employee_id: input.subject_employee_id,
        requester_id: user.id,
        note: input.note,
        status: 'in_progress',
        current_step_order: 1,
        due_date: dues[dues.length - 1],
      },
      conn,
    );

    const ctx: AssignContext = { requesterUserId: user.id, requesterEmployeeId: user.employee_id, subjectEmployeeId: input.subject_employee_id };
    let first: ProcessInstanceStep | null = null;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const assignee = await resolveAssignee(s, ctx, conn);
      const row = {
        instance_id: instanceId,
        sort_order: i + 1,
        name: s.name,
        description: s.description,
        checklist: s.checklist,
        step_type: s.step_type,
        assignee_type: s.assignee_type,
        assignee_role: s.assignee_role,
        assignee_user_id: assignee,
        duration_days: s.duration_days,
        is_required: Number(s.is_required) ? 1 : 0,
        due_date: dues[i],
        status: i === 0 ? 'in_progress' : 'pending',
        started_at: i === 0 ? toDateTimeString(new Date()) : null,
      };
      const id = await insertRow('process_instance_steps', row, conn);
      if (i === 0) first = { ...(row as unknown as ProcessInstanceStep), id };
    }
    if (first) await notifyStepActive({ id: instanceId, title }, first, conn);
    return instanceId;
  });
}

const SELECT_INSTANCE = `
  SELECT pi.*,
    ru.full_name AS requester_name,
    se.full_name AS subject_name, se.employee_code AS subject_code,
    (SELECT COUNT(*) FROM process_instance_steps s WHERE s.instance_id = pi.id) AS total_steps,
    (SELECT COUNT(*) FROM process_instance_steps s WHERE s.instance_id = pi.id AND s.status IN ('done', 'skipped')) AS finished_steps,
    cs.name AS current_step_name, cs.due_date AS current_step_due,
    cu.full_name AS current_assignee_name, ce.avatar_url AS current_assignee_avatar,
    cs.assignee_role AS current_assignee_role, cr.name AS current_role_name
  FROM process_instances pi
  LEFT JOIN users ru ON ru.id = pi.requester_id
  LEFT JOIN employees se ON se.id = pi.subject_employee_id
  LEFT JOIN process_instance_steps cs ON cs.instance_id = pi.id AND cs.sort_order = pi.current_step_order
  LEFT JOIN users cu ON cu.id = cs.assignee_user_id
  LEFT JOIN employees ce ON ce.id = cu.employee_id
  LEFT JOIN roles cr ON cr.code = cs.assignee_role`;

const FROM_INSTANCE_COUNT = `
  FROM process_instances pi
  LEFT JOIN employees se ON se.id = pi.subject_employee_id
  LEFT JOIN process_instance_steps cs ON cs.instance_id = pi.id AND cs.sort_order = pi.current_step_order`;

/** Dieu kien: phieu nguoi dung duoc xem (khoi tao, lien quan, tung / dang phu trach 1 buoc) */
function visibilityClause(user: SessionUser): { clause: string; params: (string | number)[] } | null {
  if (isProcessManager(user)) return null;
  return {
    clause: `(pi.requester_id = ? OR pi.subject_employee_id = ? OR EXISTS (
      SELECT 1 FROM process_instance_steps vs WHERE vs.instance_id = pi.id
        AND (vs.assignee_user_id = ? OR vs.completed_by = ? OR (vs.assignee_type = 'role' AND vs.assignee_role = ?))
    ))`,
    params: [user.id, user.employee_id ?? -1, user.id, user.id, user.role],
  };
}

/** Dieu kien: buoc hien tai (alias cs) dang cho nguoi dung xu ly */
function myTurnClause(user: SessionUser): { clause: string; params: (string | number)[] } {
  return {
    clause: `(cs.status = 'in_progress' AND (cs.assignee_user_id = ? OR (cs.assignee_type = 'role' AND cs.assignee_role = ?)))`,
    params: [user.id, user.role],
  };
}

export interface ProcessInstanceFilter {
  search?: string;
  status?: string;
  template_id?: number;
  /** 'assigned' = dang cho toi xu ly, 'requested' = toi khoi tao, 'overdue' = buoc hien tai qua han */
  mine?: string;
}

function buildInstanceWhere(user: SessionUser, f: ProcessInstanceFilter): WhereBuilder {
  const w = new WhereBuilder();
  const vis = visibilityClause(user);
  if (vis) w.raw(vis.clause, ...vis.params);
  w.like(['pi.title', 'pi.template_name', 'se.full_name', 'se.employee_code'], f.search);
  if (f.status && (PROCESS_INSTANCE_STATUSES as readonly string[]).includes(f.status)) w.add('pi.status = ?', f.status);
  w.add('pi.template_id = ?', f.template_id || undefined);
  if (f.mine === 'assigned') {
    const m = myTurnClause(user);
    w.raw(m.clause, ...m.params);
  }
  if (f.mine === 'requested') w.raw('pi.requester_id = ?', user.id);
  if (f.mine === 'overdue') w.raw("pi.status = 'in_progress' AND cs.due_date < CURDATE()");
  return w;
}

export async function listProcessInstances(user: SessionUser, f: ProcessInstanceFilter, page: number, pageSize: number): Promise<Paginated<ProcessInstanceListItem>> {
  const w = buildInstanceWhere(user, f);
  const res = await paginate<ProcessInstanceListItem>(
    `${SELECT_INSTANCE} ${w.sql()}
     ORDER BY FIELD(pi.status, 'in_progress', 'completed', 'rejected', 'cancelled'), pi.started_at DESC, pi.id DESC`,
    `SELECT COUNT(*) ${FROM_INSTANCE_COUNT} ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
  return { ...res, items: res.items.map((i) => ({ ...i, total_steps: Number(i.total_steps), finished_steps: Number(i.finished_steps) })) };
}

/** So lieu tom tat cho trang danh sach (trong pham vi nguoi dung duoc xem) */
export async function processInstanceStats(user: SessionUser): Promise<{ in_progress: number; my_turn: number; overdue: number; completed: number }> {
  const vis = visibilityClause(user);
  const my = myTurnClause(user);
  const row = await queryOne<{ in_progress: number; my_turn: number; overdue: number; completed: number }>(
    `SELECT
       COALESCE(SUM(pi.status = 'in_progress'), 0) AS in_progress,
       COALESCE(SUM(pi.status = 'in_progress' AND ${my.clause}), 0) AS my_turn,
       COALESCE(SUM(pi.status = 'in_progress' AND cs.due_date < CURDATE()), 0) AS overdue,
       COALESCE(SUM(pi.status = 'completed'), 0) AS completed
     ${FROM_INSTANCE_COUNT} ${vis ? `WHERE ${vis.clause}` : ''}`,
    [...my.params, ...(vis?.params ?? [])],
  );
  return {
    in_progress: Number(row?.in_progress ?? 0),
    my_turn: Number(row?.my_turn ?? 0),
    overdue: Number(row?.overdue ?? 0),
    completed: Number(row?.completed ?? 0),
  };
}

/** Nguoi dung xu ly duoc buoc nay khong */
export function canActOnStep(user: SessionUser, step: Pick<ProcessInstanceStep, 'assignee_type' | 'assignee_role' | 'assignee_user_id'>): boolean {
  if (isProcessManager(user)) return true;
  if (step.assignee_user_id !== null && step.assignee_user_id === user.id) return true;
  return step.assignee_type === 'role' && !!step.assignee_role && step.assignee_role === user.role;
}

async function loadInstance(id: number, conn?: Queryable): Promise<ProcessInstanceListItem> {
  const i = await queryOne<ProcessInstanceListItem>(`${SELECT_INSTANCE} WHERE pi.id = ?`, [id], conn);
  if (!i) throw new NotFoundError('Phiếu quy trình');
  return { ...i, total_steps: Number(i.total_steps), finished_steps: Number(i.finished_steps) };
}

async function loadInstanceSteps(id: number, conn?: Queryable): Promise<ProcessInstanceStepWithNames[]> {
  const rows = await query<ProcessInstanceStepWithNames>(
    `SELECT s.*, u.full_name AS assignee_name, e.avatar_url AS assignee_avatar, r.name AS role_name, cb.full_name AS completed_by_name
     FROM process_instance_steps s
     LEFT JOIN users u ON u.id = s.assignee_user_id
     LEFT JOIN employees e ON e.id = u.employee_id
     LEFT JOIN roles r ON r.code = s.assignee_role
     LEFT JOIN users cb ON cb.id = s.completed_by
     WHERE s.instance_id = ? ORDER BY s.sort_order`,
    [id],
    conn,
  );
  return rows.map(bool);
}

function canView(user: SessionUser, i: ProcessInstance, steps: ProcessInstanceStep[]): boolean {
  if (isProcessManager(user)) return true;
  if (i.requester_id === user.id) return true;
  if (user.employee_id && i.subject_employee_id === user.employee_id) return true;
  return steps.some(
    (s) => s.assignee_user_id === user.id || s.completed_by === user.id || (s.assignee_type === 'role' && s.assignee_role === user.role),
  );
}

export async function getProcessInstanceDetail(id: number, user: SessionUser): Promise<ProcessInstanceDetail> {
  const i = await loadInstance(id);
  const steps = await loadInstanceSteps(id);
  if (!canView(user, i, steps)) throw new ForbiddenError('Bạn không có quyền xem phiếu quy trình này');
  const dept = i.subject_employee_id
    ? await queryOne<{ name: string | null }>('SELECT d.name FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ?', [i.subject_employee_id])
    : null;
  const current = steps.find((s) => s.status === 'in_progress');
  const running = i.status === 'in_progress';
  return {
    ...i,
    subject_department: dept?.name ?? null,
    steps,
    permissions: {
      can_act: running && !!current && canActOnStep(user, current),
      can_cancel: running && (isProcessManager(user) || i.requester_id === user.id),
      can_delete: isProcessManager(user),
    },
  };
}

/**
 * Xu ly buoc dang thuc hien:
 * - Viec can lam: complete / skip (chi khi buoc khong bat buoc)
 * - Phe duyet: approve / reject (tu choi -> ket thuc phieu voi trang thai bi tu choi)
 * Xong buoc cuoi -> phieu hoan thanh; nguoc lai kich hoat buoc ke tiep va bao nguoi phu trach.
 */
export async function actOnProcessStep(instanceId: number, stepId: number, user: SessionUser, input: ProcessStepActionInput): Promise<string> {
  return transaction(async (conn) => {
    const inst = await queryOne<ProcessInstance>('SELECT * FROM process_instances WHERE id = ? FOR UPDATE', [instanceId], conn);
    if (!inst) throw new NotFoundError('Phiếu quy trình');
    if (inst.status !== 'in_progress') throw new AppError('Phiếu quy trình đã kết thúc', 409);
    const step = await queryOne<ProcessInstanceStep>('SELECT * FROM process_instance_steps WHERE id = ? AND instance_id = ? FOR UPDATE', [stepId, instanceId], conn);
    if (!step) throw new NotFoundError('Bước quy trình');
    if (step.status !== 'in_progress') throw new AppError('Bước này không phải bước đang xử lý', 409);
    if (!canActOnStep(user, step)) throw new ForbiddenError('Bạn không phụ trách bước này');

    const isApproval = step.step_type === 'approval';
    if (isApproval && (input.action === 'complete' || input.action === 'skip')) throw new AppError('Bước phê duyệt chỉ có thể duyệt hoặc từ chối', 422);
    if (!isApproval && (input.action === 'approve' || input.action === 'reject')) throw new AppError('Bước này là việc cần làm, không phải phê duyệt', 422);
    if (input.action === 'skip' && Number(step.is_required)) throw new AppError('Bước bắt buộc, không thể bỏ qua', 422);

    const newStatus = input.action === 'skip' ? 'skipped' : input.action === 'reject' ? 'rejected' : 'done';
    await execute(
      'UPDATE process_instance_steps SET status = ?, completed_by = ?, completed_at = NOW(), note = ? WHERE id = ?',
      [newStatus, user.id, input.note, step.id],
      conn,
    );

    const link = `/processes/${inst.id}`;
    if (newStatus === 'rejected') {
      await execute("UPDATE process_instances SET status = 'rejected', current_step_order = NULL, completed_at = NOW() WHERE id = ?", [inst.id], conn);
      if (inst.requester_id && inst.requester_id !== user.id) {
        await notifyUser(
          inst.requester_id,
          { title: `Quy trình bị từ chối: ${inst.title}`, message: `Bước “${step.name}” bị từ chối bởi ${user.full_name}.\nLý do: ${input.note ?? ''}`, link, type: 'warning' },
          conn,
        );
      }
      return 'Đã từ chối, phiếu quy trình kết thúc';
    }

    const next = await queryOne<ProcessInstanceStep>(
      "SELECT * FROM process_instance_steps WHERE instance_id = ? AND sort_order > ? AND status = 'pending' ORDER BY sort_order LIMIT 1",
      [inst.id, step.sort_order],
      conn,
    );
    if (!next) {
      await execute("UPDATE process_instances SET status = 'completed', current_step_order = NULL, completed_at = NOW() WHERE id = ?", [inst.id], conn);
      if (inst.requester_id && inst.requester_id !== user.id) {
        await notifyUser(inst.requester_id, { title: `Quy trình đã hoàn thành: ${inst.title}`, link, type: 'success' }, conn);
      }
      return 'Đã hoàn tất toàn bộ quy trình';
    }
    await execute("UPDATE process_instance_steps SET status = 'in_progress', started_at = NOW() WHERE id = ?", [next.id], conn);
    await execute('UPDATE process_instances SET current_step_order = ? WHERE id = ?', [next.sort_order, inst.id], conn);
    await notifyStepActive(inst, next, conn);
    return `Đã chuyển sang bước “${next.name}”`;
  });
}

/** Huy phieu dang chay (nguoi khoi tao hoac quan tri quy trinh) */
export async function cancelProcessInstance(id: number, user: SessionUser, reason: string): Promise<ProcessInstance> {
  return transaction(async (conn) => {
    const inst = await queryOne<ProcessInstance>('SELECT * FROM process_instances WHERE id = ? FOR UPDATE', [id], conn);
    if (!inst) throw new NotFoundError('Phiếu quy trình');
    if (inst.status !== 'in_progress') throw new AppError('Chỉ hủy được phiếu đang thực hiện', 409);
    if (!isProcessManager(user) && inst.requester_id !== user.id) throw new ForbiddenError('Chỉ người khởi tạo hoặc quản trị quy trình được hủy phiếu');
    await execute("UPDATE process_instance_steps SET status = 'pending', started_at = NULL WHERE instance_id = ? AND status = 'in_progress'", [id], conn);
    await execute(
      "UPDATE process_instances SET status = 'cancelled', current_step_order = NULL, cancelled_at = NOW(), cancel_reason = ? WHERE id = ?",
      [reason, id],
      conn,
    );
    if (inst.requester_id && inst.requester_id !== user.id) {
      await notifyUser(inst.requester_id, { title: `Quy trình đã bị hủy: ${inst.title}`, message: `Lý do: ${reason}`, link: `/processes/${id}`, type: 'warning' }, conn);
    }
    return inst;
  });
}

/** Xoa phieu (chi quan tri quy trinh) */
export async function deleteProcessInstance(id: number, user: SessionUser): Promise<ProcessInstance> {
  if (!isProcessManager(user)) throw new ForbiddenError();
  const inst = await queryOne<ProcessInstance>('SELECT * FROM process_instances WHERE id = ?', [id]);
  if (!inst) throw new NotFoundError('Phiếu quy trình');
  await execute('DELETE FROM process_instances WHERE id = ?', [id]);
  return inst;
}
