import 'server-only';
import { execute, insertRow, paginate, query, queryOne, queryScalar, transaction, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getSubordinateIds, type AccessScope } from '@/lib/scope';
import type { Paginated, SelectOption, SessionUser } from '@/types';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type TaskActivity,
  type TaskCard,
  type TaskChecklistItem,
  type TaskComment,
  type TaskDetail,
  type TaskPermissions,
  type TaskPriority,
  type TaskStatus,
  type TaskWithRelations,
} from '@/types/task';
import type { TaskInput, TaskMoveInput } from '@/validations/task';

/* ------------------------------------------------------------------ */
/* Pham vi & quyen                                                     */
/* ------------------------------------------------------------------ */

/**
 * Pham vi cong viec nguoi dung duoc xem:
 * - all:  quyen tasks:manage / tasks:view_all (mac dinh: quan tri)
 * - team: truong phong / truong ban (hoac quan ly truc tiep): ban than + nhan vien thuoc phong / cap duoi
 * - self: viec minh thuc hien hoac minh giao
 */
export async function getTaskScope(user: SessionUser): Promise<AccessScope> {
  if (can(user.role, 'tasks', 'manage') || can(user.role, 'tasks', 'view_all')) return { kind: 'all' };
  if (!user.employee_id) return { kind: 'self', employeeId: null };
  const subs = await getSubordinateIds(user.employee_id);
  if (subs.length > 0) return { kind: 'team', employeeIds: Array.from(new Set([user.employee_id, ...subs])) };
  return { kind: 'self', employeeId: user.employee_id };
}

/** Dieu kien SQL: cong viec ma nguoi thuc hien HOAC nguoi giao nam trong pham vi */
function scopeClause(scope: AccessScope): { clause: string; params: number[] } {
  if (scope.kind === 'all') return { clause: '', params: [] };
  const ids = scope.kind === 'self' ? [scope.employeeId ?? -1] : scope.employeeIds.length ? scope.employeeIds : [-1];
  const list = ids.map(() => '?').join(',');
  return { clause: `(t.assignee_id IN (${list}) OR t.reporter_id IN (${list}))`, params: [...ids, ...ids] };
}

function visibleIn(scope: AccessScope, t: { assignee_id: number | null; reporter_id: number | null }): boolean {
  if (scope.kind === 'all') return true;
  const ids = scope.kind === 'self' ? [scope.employeeId ?? -1] : scope.employeeIds;
  return (t.assignee_id !== null && ids.includes(t.assignee_id)) || (t.reporter_id !== null && ids.includes(t.reporter_id));
}

/** Quyen tren 1 cong viec */
function permissionsFor(user: SessionUser, scope: AccessScope, t: { assignee_id: number | null; reporter_id: number | null }): TaskPermissions {
  const me = user.employee_id;
  const isAdmin = can(user.role, 'tasks', 'manage');
  const isReporter = me !== null && t.reporter_id === me;
  const isAssignee = me !== null && t.assignee_id === me;
  // Truong phong: nguoi thuc hien la nhan vien thuoc quyen (khong tinh chinh minh)
  const isLeader = scope.kind === 'team' && t.assignee_id !== null && t.assignee_id !== me && scope.employeeIds.includes(t.assignee_id);
  const canEdit = isAdmin || isReporter || isLeader;
  return {
    can_edit: canEdit,
    can_delete: canEdit,
    can_change_status: canEdit || isAssignee,
    can_accept: canEdit,
  };
}

/** Danh sach id nhan vien duoc phep giao viec cho (theo pham vi) */
async function assignableIds(user: SessionUser, scope: AccessScope): Promise<number[] | 'any'> {
  if (scope.kind === 'all') return 'any';
  if (scope.kind === 'team') return scope.employeeIds;
  return user.employee_id ? [user.employee_id] : [];
}

/** Nhan vien co the giao viec (cho o chon "Người thực hiện") */
export async function taskAssigneeOptions(user: SessionUser): Promise<SelectOption[]> {
  const scope = await getTaskScope(user);
  const ids = await assignableIds(user, scope);
  if (ids !== 'any' && ids.length === 0) return [];
  const rows = await query<{ id: number; full_name: string; employee_code: string; department_name: string | null }>(
    `SELECT e.id, e.full_name, e.employee_code, d.name AS department_name FROM employees e
     LEFT JOIN departments d ON d.id = e.department_id
     WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned', 'terminated') ${ids === 'any' ? '' : `AND e.id IN (${ids.map(() => '?').join(',')})`}
     ORDER BY e.full_name`,
    ids === 'any' ? [] : ids,
  );
  return rows.map((r) => ({ value: r.id, label: `${r.full_name} (${r.employee_code}${r.department_name ? ` · ${r.department_name}` : ''})` }));
}

/* ------------------------------------------------------------------ */
/* Doc du lieu                                                         */
/* ------------------------------------------------------------------ */

const SELECT_TASK = `
  SELECT t.*,
    a.full_name AS assignee_name, a.employee_code AS assignee_code, a.avatar_url AS assignee_avatar,
    d.name AS department_name,
    r.full_name AS reporter_name,
    (SELECT COUNT(*) FROM task_checklist_items ci WHERE ci.task_id = t.id) AS checklist_total,
    (SELECT COUNT(*) FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.is_done = 1) AS checklist_done,
    (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) AS comment_count
  FROM tasks t
  LEFT JOIN employees a ON a.id = t.assignee_id
  LEFT JOIN departments d ON d.id = a.department_id
  LEFT JOIN employees r ON r.id = t.reporter_id`;

export interface TaskFilter {
  search?: string;
  status?: string;
  priority?: string;
  assignee_id?: number;
  department_id?: number;
  /** 'assigned' = viec toi thuc hien, 'created' = viec toi giao, 'overdue' = qua han */
  mine?: string;
}

function buildWhere(user: SessionUser, scope: AccessScope, f: TaskFilter): WhereBuilder {
  const w = new WhereBuilder();
  const sc = scopeClause(scope);
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.like(['t.title', 'a.full_name', 'a.employee_code'], f.search);
  if (f.status && (TASK_STATUSES as readonly string[]).includes(f.status)) w.add('t.status = ?', f.status);
  if (f.priority && f.priority in TASK_PRIORITY_LABELS) w.add('t.priority = ?', f.priority);
  w.add('t.assignee_id = ?', f.assignee_id || undefined);
  w.add('a.department_id = ?', f.department_id || undefined);
  if (f.mine === 'assigned') w.raw('t.assignee_id = ?', user.employee_id ?? -1);
  if (f.mine === 'created') w.raw('t.reporter_id = ?', user.employee_id ?? -1);
  if (f.mine === 'overdue') w.raw("t.status <> 'done' AND t.due_date IS NOT NULL AND t.due_date < CURDATE()");
  return w;
}

/** Danh sach co phan trang (dang bang) */
export async function listTasks(user: SessionUser, f: TaskFilter, page: number, pageSize: number): Promise<Paginated<TaskWithRelations>> {
  const scope = await getTaskScope(user);
  const w = buildWhere(user, scope, f);
  return paginate<TaskWithRelations>(
    `${SELECT_TASK} ${w.sql()}
     ORDER BY FIELD(t.status, 'in_progress', 'review', 'todo', 'done'), (t.due_date IS NULL), t.due_date, FIELD(t.priority, 'urgent', 'high', 'medium', 'low'), t.id DESC`,
    `SELECT COUNT(*) FROM tasks t LEFT JOIN employees a ON a.id = t.assignee_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

/** Toan bo cong viec cho bang kanban (gioi han 500 / lan), kem quyen keo tha tung the */
export async function listTaskBoard(user: SessionUser, f: TaskFilter): Promise<{ cards: TaskCard[]; truncated: boolean }> {
  const scope = await getTaskScope(user);
  const w = buildWhere(user, scope, { ...f, status: undefined });
  // Cot "Hoan thanh" chi lay viec xong trong 60 ngay gan day cho gon
  w.raw("(t.status <> 'done' OR t.completed_at IS NULL OR t.completed_at >= DATE_SUB(NOW(), INTERVAL 60 DAY))");
  const rows = await query<TaskWithRelations>(`${SELECT_TASK} ${w.sql()} ORDER BY t.sort_order, t.id DESC LIMIT 501`, w.params);
  const cards = rows.slice(0, 500).map((t) => {
    const p = permissionsFor(user, scope, t);
    return { ...t, can_change_status: p.can_change_status, can_accept: p.can_accept };
  });
  return { cards, truncated: rows.length > 500 };
}

/** So viec theo trang thai cua 1 nhan vien (tab Cong viec trong ho so) */
export async function taskCountsForEmployee(user: SessionUser, employeeId: number): Promise<Record<TaskStatus, number> & { overdue: number }> {
  const scope = await getTaskScope(user);
  const sc = scopeClause(scope);
  const rows = await query<{ status: TaskStatus; n: number; overdue: number }>(
    `SELECT t.status, COUNT(*) AS n, SUM(t.status <> 'done' AND t.due_date < CURDATE()) AS overdue FROM tasks t
     WHERE t.assignee_id = ? ${sc.clause ? `AND ${sc.clause}` : ''} GROUP BY t.status`,
    [employeeId, ...sc.params],
  );
  const out = { todo: 0, in_progress: 0, review: 0, done: 0, overdue: 0 };
  for (const r of rows) {
    out[r.status] = Number(r.n);
    out.overdue += Number(r.overdue ?? 0);
  }
  return out;
}

/** Nguoi dang xem co duoc xem cong viec cua nhan vien nay khong */
export async function canViewEmployeeTasks(user: SessionUser, employeeId: number): Promise<boolean> {
  const scope = await getTaskScope(user);
  if (scope.kind === 'all') return true;
  if (scope.kind === 'self') return scope.employeeId === employeeId;
  return scope.employeeIds.includes(employeeId);
}

async function loadTask(id: number, conn?: Queryable): Promise<TaskWithRelations> {
  const t = await queryOne<TaskWithRelations>(`${SELECT_TASK} WHERE t.id = ?`, [id], conn);
  if (!t) throw new NotFoundError('Công việc');
  return t;
}

/** Lay cong viec + kiem tra quyen xem */
async function loadVisible(id: number, user: SessionUser): Promise<{ task: TaskWithRelations; scope: AccessScope; perms: TaskPermissions }> {
  const task = await loadTask(id);
  const scope = await getTaskScope(user);
  if (!visibleIn(scope, task)) throw new ForbiddenError('Bạn không có quyền xem công việc này');
  return { task, scope, perms: permissionsFor(user, scope, task) };
}

export async function getTaskDetail(id: number, user: SessionUser): Promise<TaskDetail> {
  const { task, perms } = await loadVisible(id, user);
  const [checklist, comments, activities] = await Promise.all([
    query<TaskChecklistItem>('SELECT id, task_id, content, is_done, sort_order FROM task_checklist_items WHERE task_id = ? ORDER BY sort_order, id', [id]),
    query<TaskComment>(
      `SELECT c.id, c.task_id, c.user_id, c.content, c.created_at, COALESCE(e.full_name, u.full_name) AS user_name
       FROM task_comments c LEFT JOIN users u ON u.id = c.user_id LEFT JOIN employees e ON e.id = u.employee_id
       WHERE c.task_id = ? ORDER BY c.created_at, c.id`,
      [id],
    ),
    query<TaskActivity>(
      `SELECT a.id, a.task_id, a.user_id, a.action, a.detail, a.created_at, COALESCE(e.full_name, u.full_name) AS user_name
       FROM task_activities a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN employees e ON e.id = u.employee_id
       WHERE a.task_id = ? ORDER BY a.created_at DESC, a.id DESC LIMIT 50`,
      [id],
    ),
  ]);
  return { ...task, checklist, comments, activities, permissions: perms };
}

/* ------------------------------------------------------------------ */
/* Ghi du lieu                                                         */
/* ------------------------------------------------------------------ */

async function logActivity(taskId: number, user: SessionUser, action: string, detail: string | null, conn?: Queryable): Promise<void> {
  await insertRow('task_activities', { task_id: taskId, user_id: user.id, action, detail }, conn);
}

const link = (id: number): string => `/tasks/${id}`;

async function assertAssignable(user: SessionUser, scope: AccessScope, assigneeId: number | null): Promise<void> {
  if (assigneeId === null) return;
  const ids = await assignableIds(user, scope);
  if (ids !== 'any' && !ids.includes(assigneeId)) throw new ForbiddenError('Bạn chỉ giao việc được cho bản thân hoặc nhân viên thuộc phòng / ban mình quản lý');
  const ok = await queryScalar<number>("SELECT COUNT(*) FROM employees WHERE id = ? AND deleted_at IS NULL", [assigneeId]);
  if (!Number(ok)) throw new AppError('Người thực hiện không tồn tại', 422);
}

export async function createTask(user: SessionUser, input: TaskInput): Promise<number> {
  const scope = await getTaskScope(user);
  // Khong chon nguoi thuc hien -> giao cho chinh minh
  const assignee = input.assignee_id ?? user.employee_id ?? null;
  await assertAssignable(user, scope, assignee);
  const id = await transaction(async (conn) => {
    const minOrder = await queryScalar<number>("SELECT COALESCE(MIN(sort_order), 0) FROM tasks WHERE status = 'todo'", [], conn);
    const newId = await insertRow(
      'tasks',
      {
        title: input.title,
        description: input.description,
        priority: input.priority,
        assignee_id: assignee,
        reporter_id: user.employee_id,
        created_by: user.id,
        start_date: input.start_date,
        due_date: input.due_date,
        progress: input.progress,
        status: 'todo',
        sort_order: Number(minOrder ?? 0) - 1,
      },
      conn,
    );
    await logActivity(newId, user, 'created', `Tạo công việc${assignee && assignee !== user.employee_id ? ' và giao việc' : ''}`, conn);
    return newId;
  });
  if (assignee && assignee !== user.employee_id) {
    await notifyEmployee(assignee, {
      title: `Bạn được giao việc: ${input.title}`,
      message: `${user.full_name} giao cho bạn${input.due_date ? ` · hạn ${input.due_date.split('-').reverse().join('/')}` : ''} · ưu tiên ${TASK_PRIORITY_LABELS[input.priority].toLowerCase()}`,
      link: link(id),
      type: 'info',
    });
  }
  return id;
}

export async function updateTask(id: number, user: SessionUser, input: TaskInput): Promise<void> {
  const { task, scope, perms } = await loadVisible(id, user);
  if (!perms.can_edit) throw new ForbiddenError('Chỉ người giao việc, trưởng phòng hoặc quản trị mới sửa được công việc');
  const assignee = input.assignee_id ?? task.assignee_id;
  if (assignee !== task.assignee_id) await assertAssignable(user, scope, assignee);
  const changes: string[] = [];
  if (input.title !== task.title) changes.push('tên');
  if ((input.description ?? null) !== (task.description ?? null)) changes.push('mô tả');
  if (input.priority !== task.priority) changes.push(`ưu tiên → ${TASK_PRIORITY_LABELS[input.priority]}`);
  if ((input.due_date ?? null) !== (task.due_date ?? null)) changes.push(`hạn → ${input.due_date ? input.due_date.split('-').reverse().join('/') : 'không có'}`);
  if ((input.start_date ?? null) !== (task.start_date ?? null)) changes.push('ngày bắt đầu');
  if (input.progress !== task.progress) changes.push(`tiến độ → ${input.progress}%`);
  await transaction(async (conn) => {
    await updateRow(
      'tasks',
      id,
      {
        title: input.title,
        description: input.description,
        priority: input.priority,
        assignee_id: assignee,
        start_date: input.start_date,
        due_date: input.due_date,
        progress: input.progress,
      },
      conn,
    );
    if (changes.length) await logActivity(id, user, 'updated', `Cập nhật ${changes.join(', ')}`, conn);
    if (assignee !== task.assignee_id) await logActivity(id, user, 'assigned', 'Giao lại người thực hiện', conn);
  });
  if (assignee && assignee !== task.assignee_id && assignee !== user.employee_id) {
    await notifyEmployee(assignee, { title: `Bạn được giao việc: ${input.title}`, message: `${user.full_name} giao lại cho bạn`, link: link(id), type: 'info' });
  }
}

/** Doi trang thai (keo tha kanban hoac nut tren trang chi tiet) */
export async function moveTask(id: number, user: SessionUser, input: TaskMoveInput): Promise<void> {
  const { task, scope, perms } = await loadVisible(id, user);
  if (!perms.can_change_status) throw new ForbiddenError('Bạn không có quyền cập nhật trạng thái công việc này');
  const target = input.status;
  if (target === 'done' && task.status !== 'done' && !perms.can_accept) {
    throw new ForbiddenError('Công việc cần được người giao việc / trưởng phòng nghiệm thu. Hãy chuyển sang cột "Nghiệm thu".');
  }
  if (task.status === 'done' && target !== 'done' && !perms.can_accept) {
    throw new ForbiddenError('Công việc đã nghiệm thu hoàn thành, chỉ người giao việc / trưởng phòng mới mở lại được');
  }
  await transaction(async (conn) => {
    const fields: Record<string, string | number | null> = { status: target };
    if (target === 'done' && task.status !== 'done') {
      fields.completed_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
      fields.progress = 100;
    }
    if (target !== 'done') fields.completed_at = null;
    if (target === 'todo' && task.status !== 'todo') fields.progress = Math.min(task.progress, 0);
    await updateRow('tasks', id, fields, conn);
    // Thu tu trong cot dich: chi cap nhat cac viec nguoi dung duoc xem
    if (input.order && input.order.length) {
      const ids = input.order.slice(0, 1000);
      const rows = await query<{ id: number; assignee_id: number | null; reporter_id: number | null }>(
        `SELECT id, assignee_id, reporter_id FROM tasks WHERE id IN (${ids.map(() => '?').join(',')})`,
        ids,
        conn,
      );
      const allowed = new Set(rows.filter((r) => visibleIn(scope, r)).map((r) => r.id));
      let i = 0;
      for (const tid of ids) {
        if (!allowed.has(tid)) continue;
        await execute('UPDATE tasks SET sort_order = ? WHERE id = ?', [i++, tid], conn);
      }
    }
    if (target !== task.status) await logActivity(id, user, 'status', `${TASK_STATUS_LABELS[task.status]} → ${TASK_STATUS_LABELS[target]}`, conn);
  });
  if (target === task.status) return;
  // Thong bao cho ben con lai
  const notifyOther = async (employeeId: number | null, title: string, message: string): Promise<void> => {
    if (employeeId && employeeId !== user.employee_id) await notifyEmployee(employeeId, { title, message, link: link(id), type: 'info' });
  };
  if (target === 'review') await notifyOther(task.reporter_id, `Cần nghiệm thu: ${task.title}`, `${user.full_name} đã chuyển công việc sang Nghiệm thu`);
  else if (target === 'done') await notifyOther(task.assignee_id, `Đã nghiệm thu: ${task.title}`, `${user.full_name} xác nhận công việc hoàn thành`);
  else if (task.status === 'review' && target === 'in_progress')
    await notifyOther(task.assignee_id, `Cần làm lại: ${task.title}`, `${user.full_name} trả lại công việc để tiếp tục thực hiện`);
}

export async function deleteTask(id: number, user: SessionUser): Promise<void> {
  const { perms } = await loadVisible(id, user);
  if (!perms.can_delete) throw new ForbiddenError('Chỉ người giao việc, trưởng phòng hoặc quản trị mới xóa được công việc');
  await execute('DELETE FROM tasks WHERE id = ?', [id]);
}

export async function addTaskComment(id: number, user: SessionUser, content: string): Promise<number> {
  const { task } = await loadVisible(id, user);
  const cid = await insertRow('task_comments', { task_id: id, user_id: user.id, content });
  for (const emp of new Set([task.assignee_id, task.reporter_id])) {
    if (emp && emp !== user.employee_id) {
      await notifyEmployee(emp, { title: `Bình luận mới: ${task.title}`, message: `${user.full_name}: ${content.slice(0, 120)}`, link: link(id), type: 'info' });
    }
  }
  return cid;
}

/* ---- Checklist ---- */

async function assertCanWork(id: number, user: SessionUser): Promise<TaskWithRelations> {
  const { task, perms } = await loadVisible(id, user);
  if (!perms.can_change_status) throw new ForbiddenError('Bạn không có quyền cập nhật checklist của công việc này');
  return task;
}

export async function addChecklistItem(id: number, user: SessionUser, content: string): Promise<number> {
  await assertCanWork(id, user);
  const max = await queryScalar<number>('SELECT COALESCE(MAX(sort_order), 0) FROM task_checklist_items WHERE task_id = ?', [id]);
  const itemId = await insertRow('task_checklist_items', { task_id: id, content, sort_order: Number(max ?? 0) + 1 });
  await syncProgress(id);
  return itemId;
}

export async function updateChecklistItem(id: number, itemId: number, user: SessionUser, input: { content?: string; is_done?: boolean }): Promise<void> {
  await assertCanWork(id, user);
  const item = await queryOne<{ id: number }>('SELECT id FROM task_checklist_items WHERE id = ? AND task_id = ?', [itemId, id]);
  if (!item) throw new NotFoundError('Mục checklist');
  const fields: Record<string, string | boolean> = {};
  if (input.content !== undefined) fields.content = input.content;
  if (input.is_done !== undefined) fields.is_done = input.is_done;
  if (Object.keys(fields).length) await updateRow('task_checklist_items', itemId, fields);
  await syncProgress(id);
}

export async function deleteChecklistItem(id: number, itemId: number, user: SessionUser): Promise<void> {
  await assertCanWork(id, user);
  await execute('DELETE FROM task_checklist_items WHERE id = ? AND task_id = ?', [itemId, id]);
  await syncProgress(id);
}

/** Co checklist -> tien do = % muc da xong (tru khi viec da hoan thanh) */
async function syncProgress(id: number): Promise<void> {
  await execute(
    `UPDATE tasks t
     JOIN (SELECT task_id, COUNT(*) AS total, SUM(is_done) AS done FROM task_checklist_items WHERE task_id = ? GROUP BY task_id) c ON c.task_id = t.id
     SET t.progress = ROUND(c.done * 100 / c.total)
     WHERE t.id = ? AND t.status <> 'done'`,
    [id, id],
  );
}

export type { TaskPriority };
