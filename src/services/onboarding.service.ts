import 'server-only';
import { execute, getPool, insertRow, query, queryOne, transaction, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyRoles, notifyUser } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope, scopeCondition } from '@/lib/scope';
import type { Role, SessionUser } from '@/types';
import type {
  ChecklistAssigneeType,
  ChecklistTemplate,
  ChecklistTemplateItem,
  ChecklistTemplateWithStats,
  ChecklistType,
  EmployeeChecklistItemWithNames,
  EmployeeChecklistWithStats,
  MyChecklistTask,
} from '@/types/onboarding';
import type {
  AddChecklistItemInput,
  ChecklistItemTemplateInput,
  ChecklistTemplateInput,
  CreateChecklistInput,
  UpdateChecklistItemInput,
} from '@/validations/onboarding';
import { getSetting } from './settings.service';

/* ============================ MAU CHECKLIST ============================ */

export async function listChecklistTemplates(type?: string): Promise<ChecklistTemplateWithStats[]> {
  const w = new WhereBuilder();
  w.add('t.checklist_type = ?', type);
  return query<ChecklistTemplateWithStats>(
    `SELECT t.*, (SELECT COUNT(*) FROM checklist_template_items i WHERE i.template_id = t.id) AS item_count
     FROM checklist_templates t ${w.sql()} ORDER BY t.checklist_type, t.is_default DESC, t.name`,
    w.params,
  );
}

export async function getChecklistTemplate(id: number): Promise<{ template: ChecklistTemplate; items: ChecklistTemplateItem[] }> {
  const template = await queryOne<ChecklistTemplate>('SELECT * FROM checklist_templates WHERE id = ?', [id]);
  if (!template) throw new NotFoundError('Mẫu danh sách công việc');
  const items = await query<ChecklistTemplateItem>('SELECT * FROM checklist_template_items WHERE template_id = ? ORDER BY sort_order, id', [id]);
  return { template, items };
}

/** Moi loai chi co 1 mau mac dinh */
async function clearOtherDefaults(type: ChecklistType, exceptId: number, conn: Queryable): Promise<void> {
  await execute('UPDATE checklist_templates SET is_default = 0 WHERE checklist_type = ? AND id <> ?', [type, exceptId], conn);
}

export async function createChecklistTemplate(input: ChecklistTemplateInput): Promise<number> {
  return transaction(async (conn) => {
    const id = await insertRow('checklist_templates', { ...input }, conn);
    if (input.is_default) await clearOtherDefaults(input.checklist_type, id, conn);
    return id;
  });
}

export async function updateChecklistTemplate(id: number, input: ChecklistTemplateInput): Promise<void> {
  await getChecklistTemplate(id);
  await transaction(async (conn) => {
    await updateRow('checklist_templates', id, { ...input }, conn);
    if (input.is_default) await clearOtherDefaults(input.checklist_type, id, conn);
  });
}

export async function deleteChecklistTemplate(id: number): Promise<void> {
  await getChecklistTemplate(id);
  await execute('DELETE FROM checklist_templates WHERE id = ?', [id]);
}

export async function addTemplateItem(templateId: number, input: ChecklistItemTemplateInput): Promise<number> {
  await getChecklistTemplate(templateId);
  const max = await queryOne<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM checklist_template_items WHERE template_id = ?', [templateId]);
  return insertRow('checklist_template_items', { ...input, template_id: templateId, sort_order: Number(max?.m ?? 0) + 1 });
}

async function getTemplateItem(id: number): Promise<ChecklistTemplateItem> {
  const item = await queryOne<ChecklistTemplateItem>('SELECT * FROM checklist_template_items WHERE id = ?', [id]);
  if (!item) throw new NotFoundError('Công việc mẫu');
  return item;
}

export async function updateTemplateItem(id: number, input: ChecklistItemTemplateInput): Promise<void> {
  await getTemplateItem(id);
  await updateRow('checklist_template_items', id, { ...input });
}

export async function deleteTemplateItem(id: number): Promise<void> {
  await getTemplateItem(id);
  await execute('DELETE FROM checklist_template_items WHERE id = ?', [id]);
}

/** Doi thu tu cong viec trong mau (len / xuong 1 bac) */
export async function moveTemplateItem(id: number, direction: 'up' | 'down'): Promise<void> {
  const item = await getTemplateItem(id);
  const items = await query<ChecklistTemplateItem>('SELECT * FROM checklist_template_items WHERE template_id = ? ORDER BY sort_order, id', [item.template_id]);
  const idx = items.findIndex((i) => i.id === id);
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= items.length) return;
  const reordered = [...items];
  [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
  await transaction(async (conn) => {
    for (const [i, it] of reordered.entries()) await execute('UPDATE checklist_template_items SET sort_order = ? WHERE id = ?', [i + 1, it.id], conn);
  });
}

/* ============================ TAO CHECKLIST ============================ */

function addDays(date: string, days: number): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const TYPE_LABEL: Record<ChecklistType, string> = { onboarding: 'tiếp nhận', offboarding: 'nghỉ việc' };

/** Vai tro he thong phu trach cac loai cong viec khong gan nguoi cu the */
const ROLE_FOR_ASSIGNEE: Partial<Record<ChecklistAssigneeType, Role[]>> = {
  hr: ['hr'],
  it: ['admin'],
  accountant: ['accountant'],
};

export interface CreateChecklistOptions {
  templateId?: number | null;
  createdBy?: number | null;
}

/**
 * Tao checklist cho nhan vien tu mau (mau chi dinh hoac mau mac dinh cua loai).
 * @returns id checklist, hoac null neu khong co mau phu hop
 */
export async function createChecklistForEmployee(
  employeeId: number,
  type: ChecklistType,
  referenceDate: string,
  opts: CreateChecklistOptions = {},
  conn?: Queryable,
): Promise<number | null> {
  const run = async (c: Queryable): Promise<{ id: number; notifyUsers: number[]; notifyRoleSet: Set<Role>; employeeName: string } | null> => {
    const template = opts.templateId
      ? await queryOne<ChecklistTemplate>('SELECT * FROM checklist_templates WHERE id = ? AND checklist_type = ?', [opts.templateId, type], c)
      : await queryOne<ChecklistTemplate>(
          'SELECT * FROM checklist_templates WHERE checklist_type = ? AND is_active = 1 ORDER BY is_default DESC, id LIMIT 1',
          [type],
          c,
        );
    if (!template) return null;
    const items = await query<ChecklistTemplateItem>('SELECT * FROM checklist_template_items WHERE template_id = ? ORDER BY sort_order, id', [template.id], c);
    const emp = await queryOne<{ full_name: string; manager_id: number | null; own_user: number | null; manager_user: number | null }>(
      `SELECT e.full_name, e.manager_id,
         (SELECT u.id FROM users u WHERE u.employee_id = e.id AND u.is_active = 1 LIMIT 1) AS own_user,
         (SELECT u.id FROM users u WHERE u.employee_id = e.manager_id AND u.is_active = 1 LIMIT 1) AS manager_user
       FROM employees e WHERE e.id = ?`,
      [employeeId],
      c,
    );
    if (!emp) throw new NotFoundError('Nhân viên');
    const checklistId = await insertRow(
      'employee_checklists',
      { employee_id: employeeId, template_id: template.id, checklist_type: type, reference_date: referenceDate.slice(0, 10), created_by: opts.createdBy ?? null },
      c,
    );
    const notifyUsers = new Set<number>();
    const notifyRoleSet = new Set<Role>();
    for (const [i, it] of items.entries()) {
      let assignee: number | null = null;
      if (it.assignee_type === 'manager') assignee = emp.manager_user;
      if (it.assignee_type === 'employee') assignee = emp.own_user;
      if (assignee) notifyUsers.add(assignee);
      else (ROLE_FOR_ASSIGNEE[it.assignee_type] ?? ['hr']).forEach((r) => notifyRoleSet.add(r));
      await insertRow(
        'employee_checklist_items',
        {
          checklist_id: checklistId,
          title: it.title,
          description: it.description,
          assignee_type: it.assignee_type,
          assignee_user_id: assignee,
          due_date: addDays(referenceDate, it.due_offset_days),
          sort_order: i + 1,
        },
        c,
      );
    }
    return { id: checklistId, notifyUsers: [...notifyUsers], notifyRoleSet, employeeName: emp.full_name };
  };

  const result = conn ? await run(conn) : await transaction(run);
  if (!result) return null;
  const msg = {
    title: `Bạn được giao việc ${TYPE_LABEL[type]} ${result.employeeName}`,
    message: 'Xem danh sách công việc được giao cho bạn',
    link: `/onboarding/${result.id}`,
    type: 'info' as const,
  };
  // Thong bao sau khi ghi DB; loi thong bao khong lam hong luong chinh
  try {
    for (const u of result.notifyUsers) await notifyUser(u, msg, conn ?? getPool());
    if (result.notifyRoleSet.size) await notifyRoles([...result.notifyRoleSet], msg, conn ?? getPool());
  } catch (err) {
    console.error('[ONBOARDING] Gui thong bao that bai', err);
  }
  return result.id;
}

/** Cau hinh bat/tat tu dong tao checklist */
async function autoChecklistEnabled(conn: Queryable): Promise<boolean> {
  const v = await getSetting('onboarding.auto_checklist', conn);
  return v === null || v === 'true' || v === '1';
}

/**
 * Hook: tu tao checklist tiep nhan khi co nhan vien moi (goi SAU khi tao nhan vien).
 * Khong bao gio nem loi (khong lam hong viec tao nhan vien).
 */
export async function startOnboardingSafe(employeeId: number, hireDate: string, createdBy?: number | null): Promise<number | null> {
  try {
    if (!(await autoChecklistEnabled(getPool()))) return null;
    return await createChecklistForEmployee(employeeId, 'onboarding', hireDate, { createdBy });
  } catch (err) {
    console.error('[ONBOARDING] Khong tao duoc checklist tiep nhan', err);
    return null;
  }
}

/**
 * Hook: bat dau quy trinh nghi viec (goi khi don nghi viec duoc duyet cuoi cung).
 * Bo qua neu nhan vien dang co checklist nghi viec chua hoan tat.
 */
export async function startOffboarding(employeeId: number, lastDay: string, conn?: Queryable): Promise<number | null> {
  const c = conn ?? getPool();
  if (!(await autoChecklistEnabled(c))) return null;
  const existing = await queryOne<{ id: number }>(
    "SELECT id FROM employee_checklists WHERE employee_id = ? AND checklist_type = 'offboarding' AND status = 'in_progress' LIMIT 1",
    [employeeId],
    c,
  );
  if (existing) return existing.id;
  return createChecklistForEmployee(employeeId, 'offboarding', lastDay, {}, conn);
}

export async function createChecklistManual(input: CreateChecklistInput, user: SessionUser): Promise<number> {
  const id = await createChecklistForEmployee(input.employee_id, input.checklist_type, input.reference_date, {
    templateId: input.template_id,
    createdBy: user.id,
  });
  if (!id) throw new AppError('Chưa có mẫu danh sách công việc phù hợp. Tạo mẫu trước khi tạo danh sách công việc.', 422, { template_id: ['Chưa có mẫu danh sách công việc cho loại này'] });
  return id;
}

/* ============================ DANH SACH / CHI TIET ============================ */

const SELECT_CHECKLIST = `
  SELECT c.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, t.name AS template_name,
    (SELECT COUNT(*) FROM employee_checklist_items i WHERE i.checklist_id = c.id) AS total_items,
    (SELECT COUNT(*) FROM employee_checklist_items i WHERE i.checklist_id = c.id AND i.status <> 'pending') AS done_items,
    (SELECT COUNT(*) FROM employee_checklist_items i WHERE i.checklist_id = c.id AND i.status = 'pending' AND i.due_date < CURDATE()) AS overdue_items
  FROM employee_checklists c
  JOIN employees e ON e.id = c.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN checklist_templates t ON t.id = c.template_id`;

export interface ChecklistFilter {
  search?: string;
  checklist_type?: string;
  status?: string;
}

export async function listChecklists(filter: ChecklistFilter, user: SessionUser): Promise<EmployeeChecklistWithStats[]> {
  const w = new WhereBuilder();
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  w.add('c.checklist_type = ?', filter.checklist_type);
  w.add('c.status = ?', filter.status);
  const scope = await getAccessScope(user, 'onboarding');
  const sc = scopeCondition(scope, 'c.employee_id');
  if (sc.clause) {
    // Ngoai pham vi, nguoi dung van thay checklist co viec giao cho minh
    w.raw(`(${sc.clause} OR EXISTS (SELECT 1 FROM employee_checklist_items mi WHERE mi.checklist_id = c.id AND mi.assignee_user_id = ?))`, ...sc.params, user.id);
  }
  return query<EmployeeChecklistWithStats>(`${SELECT_CHECKLIST} ${w.sql()} ORDER BY c.status, c.reference_date DESC, c.id DESC LIMIT 300`, w.params);
}

/** Cac loai cong viec theo vai tro ma nguoi dung phu trach (viec khong gan nguoi cu the) */
function coveredAssigneeTypes(user: SessionUser): ChecklistAssigneeType[] {
  const types = new Set<ChecklistAssigneeType>();
  if (can(user.role, 'onboarding', 'manage')) types.add('hr');
  if (user.role === 'admin') {
    types.add('it');
    types.add('hr');
    types.add('accountant');
  }
  if (user.role === 'accountant') types.add('accountant');
  return [...types];
}

/** Viec cho xu ly cua nguoi dung hien tai */
export async function listMyTasks(user: SessionUser): Promise<MyChecklistTask[]> {
  const types = coveredAssigneeTypes(user);
  const typeClause = types.length ? `OR (i.assignee_user_id IS NULL AND i.assignee_type IN (${types.map(() => '?').join(',')}))` : '';
  return query<MyChecklistTask>(
    `SELECT i.*, c.employee_id, c.checklist_type, e.full_name AS employee_name, e.employee_code
     FROM employee_checklist_items i
     JOIN employee_checklists c ON c.id = i.checklist_id
     JOIN employees e ON e.id = c.employee_id
     WHERE i.status = 'pending' AND c.status = 'in_progress' AND (i.assignee_user_id = ? ${typeClause})
     ORDER BY i.due_date IS NULL, i.due_date, i.id LIMIT 100`,
    [user.id, ...types],
  );
}

export interface ChecklistDetail {
  checklist: EmployeeChecklistWithStats;
  items: EmployeeChecklistItemWithNames[];
}

async function canSeeChecklist(user: SessionUser, employeeId: number, checklistId: number): Promise<boolean> {
  const scope = await getAccessScope(user, 'onboarding');
  if (inScope(scope, employeeId)) return true;
  const mine = await queryOne<{ id: number }>('SELECT id FROM employee_checklist_items WHERE checklist_id = ? AND assignee_user_id = ? LIMIT 1', [checklistId, user.id]);
  if (mine) return true;
  const types = coveredAssigneeTypes(user);
  if (!types.length) return false;
  const roleTask = await queryOne<{ id: number }>(
    `SELECT id FROM employee_checklist_items WHERE checklist_id = ? AND assignee_user_id IS NULL AND assignee_type IN (${types.map(() => '?').join(',')}) LIMIT 1`,
    [checklistId, ...types],
  );
  return !!roleTask;
}

export async function getChecklist(id: number, user: SessionUser): Promise<ChecklistDetail> {
  const checklist = await queryOne<EmployeeChecklistWithStats>(`${SELECT_CHECKLIST} WHERE c.id = ?`, [id]);
  if (!checklist) throw new NotFoundError('Checklist');
  if (!(await canSeeChecklist(user, checklist.employee_id, id))) throw new ForbiddenError('Bạn không có quyền xem danh sách công việc này');
  const items = await query<EmployeeChecklistItemWithNames>(
    `SELECT i.*, au.full_name AS assignee_name, du.full_name AS done_by_name
     FROM employee_checklist_items i
     LEFT JOIN users au ON au.id = i.assignee_user_id
     LEFT JOIN users du ON du.id = i.done_by
     WHERE i.checklist_id = ? ORDER BY i.sort_order, i.id`,
    [id],
  );
  return { checklist, items };
}

/** Nguoi dung co duoc cap nhat cong viec nay khong */
export function canUpdateItem(user: SessionUser, item: { assignee_user_id: number | null; assignee_type: ChecklistAssigneeType }): boolean {
  if (can(user.role, 'onboarding', 'manage')) return true;
  if (item.assignee_user_id !== null) return item.assignee_user_id === user.id;
  return coveredAssigneeTypes(user).includes(item.assignee_type);
}

export async function updateChecklistItem(itemId: number, input: UpdateChecklistItemInput, user: SessionUser): Promise<{ checklist_id: number; completed: boolean }> {
  const item = await queryOne<EmployeeChecklistItemWithNames & { checklist_status: string }>(
    'SELECT i.*, c.status AS checklist_status FROM employee_checklist_items i JOIN employee_checklists c ON c.id = i.checklist_id WHERE i.id = ?',
    [itemId],
  );
  if (!item) throw new NotFoundError('Công việc');
  if (!canUpdateItem(user, item)) throw new ForbiddenError('Công việc này không được giao cho bạn');
  return transaction(async (conn) => {
    const done = input.status !== 'pending';
    await execute(
      'UPDATE employee_checklist_items SET status = ?, note = ?, done_by = ?, done_at = ? WHERE id = ?',
      [input.status, input.note, done ? user.id : null, done ? new Date() : null, itemId],
      conn,
    );
    const pending = await queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM employee_checklist_items WHERE checklist_id = ? AND status = 'pending'", [item.checklist_id], conn);
    const completed = Number(pending?.c ?? 0) === 0;
    await execute(
      `UPDATE employee_checklists SET status = ?, completed_at = ${completed ? 'COALESCE(completed_at, NOW())' : 'NULL'} WHERE id = ?`,
      [completed ? 'completed' : 'in_progress', item.checklist_id],
      conn,
    );
    return { checklist_id: item.checklist_id, completed };
  });
}

export async function addChecklistItem(checklistId: number, input: AddChecklistItemInput): Promise<number> {
  const c = await queryOne<{ id: number }>('SELECT id FROM employee_checklists WHERE id = ?', [checklistId]);
  if (!c) throw new NotFoundError('Checklist');
  const max = await queryOne<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM employee_checklist_items WHERE checklist_id = ?', [checklistId]);
  const id = await insertRow('employee_checklist_items', { ...input, checklist_id: checklistId, sort_order: Number(max?.m ?? 0) + 1 });
  await execute("UPDATE employee_checklists SET status = 'in_progress', completed_at = NULL WHERE id = ?", [checklistId]);
  return id;
}

export async function deleteChecklist(id: number): Promise<void> {
  const c = await queryOne<{ id: number }>('SELECT id FROM employee_checklists WHERE id = ?', [id]);
  if (!c) throw new NotFoundError('Checklist');
  await execute('DELETE FROM employee_checklists WHERE id = ?', [id]);
}

/** Kiem tra trung: dang co checklist cung loai chua xong */
export async function hasOpenChecklist(employeeId: number, type: ChecklistType): Promise<boolean> {
  const r = await queryOne<{ id: number }>(
    "SELECT id FROM employee_checklists WHERE employee_id = ? AND checklist_type = ? AND status = 'in_progress' LIMIT 1",
    [employeeId, type],
  );
  return !!r;
}

export { ConflictError };
