import 'server-only';
import { writeAudit } from '@/lib/audit';
import { execute, getPool, insertRow, query, queryOne, transaction, updateRow, type Queryable } from '@/lib/db';
import {
  buildChangeSet,
  changedFields,
  detectConflicts,
  diffSnapshots,
  isEmployedAsOf,
  legacyHistoryChangeSet,
  normalizeValue,
  rebaseChangeSet,
  reconstructAsOf,
  snapshotOf,
} from '@/lib/effective-dated';
import { AppError, NotFoundError } from '@/lib/errors';
import { formatDate, formatNumber, todayString } from '@/lib/format';
import { notifyEmployee, notifyUsersWithPermission } from '@/lib/notify';
import type { NextRequest } from 'next/server';
import type { SessionUser } from '@/types';
import { EMPLOYMENT_TYPE_LABELS, type EmploymentType } from '@/types/common';
import { EMPLOYEE_STATUS_LABELS, JOB_CHANGE_TYPE_LABELS, type EmployeeStatus, type JobChangeType } from '@/types/employee';
import {
  EMPLOYEE_CHANGE_TYPE_LABELS,
  SALARY_FIELDS,
  TRACKED_FIELDS,
  TRACKED_FIELD_LABELS,
  type ChangeEvent,
  type ChangeSet,
  type DisplayFieldChange,
  type EmployeeAsOf,
  type EmployeeChange,
  type EmployeeChangeType,
  type OrgPlacement,
  type TimelineItem,
  type TrackedField,
  type TrackedSnapshot,
  type TrackedValue,
} from '@/types/employee-change';
import type { EmployeeChangeInput } from '@/validations/employee-change';

/**
 * Ho so theo thoi gian: quyet dinh nhan su co ngay hieu luc.
 *
 * Nguon du lieu dong thoi gian:
 *  - employee_changes: quyet dinh (cho hieu luc / da hieu luc / da huy), luu { from, to } tung truong
 *  - employee_job_histories chua lien ket quyet dinh: lich su cu do cac module khac ghi (tiep nhan,
 *    sua ho so, ket thuc thu viec, xep bac luong...). Khi ap dung quyet dinh, he thong van ghi 1 dong vao
 *    bang nay (co employee_change_id) de bao cao BHXH... dung nhu cu; dong lien ket khong hien lai tren dong thoi gian.
 */

const TRACKED_COLUMNS = TRACKED_FIELDS.map((f) => `e.${f}`).join(', ');

/** Nhan quyet dinh -> loai qua trinh cong tac cu (de ghi dong lien ket) */
const JOB_TYPE_OF: Record<EmployeeChangeType, JobChangeType> = {
  promotion: 'promotion',
  transfer: 'transfer',
  salary_adjustment: 'salary_change',
  manager_change: 'other',
  employment_change: 'other',
  other: 'other',
};

const DECISION_TONES: Record<EmployeeChangeType, TimelineItem['tone']> = {
  promotion: 'purple',
  transfer: 'blue',
  salary_adjustment: 'yellow',
  manager_change: 'gray',
  employment_change: 'orange',
  other: 'gray',
};

const HISTORY_TONES: Record<JobChangeType, TimelineItem['tone']> = {
  hire: 'green',
  promotion: 'purple',
  transfer: 'blue',
  salary_change: 'yellow',
  demotion: 'orange',
  termination: 'red',
  other: 'gray',
};

/* ------------------------------------------------------------------ */
/* Doc du lieu                                                         */
/* ------------------------------------------------------------------ */

interface EmployeeTrackedRow extends Record<TrackedField, unknown> {
  id: number;
  full_name: string;
  hire_date: string;
  termination_date: string | null;
}

async function getTrackedEmployee(employeeId: number, conn: Queryable, forUpdate = false): Promise<EmployeeTrackedRow> {
  const row = await queryOne<EmployeeTrackedRow>(
    `SELECT e.id, e.full_name, e.hire_date, e.termination_date, ${TRACKED_COLUMNS}
     FROM employees e WHERE e.id = ? AND e.deleted_at IS NULL${forUpdate ? ' FOR UPDATE' : ''}`,
    [employeeId],
    conn,
  );
  if (!row) throw new NotFoundError('Nhân viên');
  return row;
}

interface DecisionRow extends EmployeeChange {
  created_by_name: string | null;
}

interface HistoryRow {
  id: number;
  employee_id: number;
  change_type: JobChangeType;
  effective_date: string;
  decision_no: string | null;
  from_department_id: number | null;
  to_department_id: number | null;
  from_position_id: number | null;
  to_position_id: number | null;
  old_salary: number | null;
  new_salary: number | null;
  note: string | null;
  created_at: string;
  created_by_name: string | null;
}

/** Thu tu on dinh trong cung ngay: thoi diem tao, roi id */
function seqOf(createdAt: string, id: number): number {
  return (Date.parse(createdAt.replace(' ', 'T')) || 0) + id / 1e6;
}

async function loadDecisions(employeeIds: number[] | null, conn: Queryable): Promise<DecisionRow[]> {
  if (employeeIds && employeeIds.length === 0) return [];
  return query<DecisionRow>(
    `SELECT c.*, u.full_name AS created_by_name
     FROM employee_changes c LEFT JOIN users u ON u.id = c.created_by
     ${employeeIds ? `WHERE c.employee_id IN (${employeeIds.map(() => '?').join(',')})` : ''}
     ORDER BY c.effective_date, c.id`,
    employeeIds ?? [],
    conn,
  );
}

async function loadHistories(employeeIds: number[] | null, conn: Queryable): Promise<HistoryRow[]> {
  if (employeeIds && employeeIds.length === 0) return [];
  return query<HistoryRow>(
    `SELECT h.id, h.employee_id, h.change_type, h.effective_date, h.decision_no, h.from_department_id, h.to_department_id,
            h.from_position_id, h.to_position_id, h.old_salary, h.new_salary, h.note, h.created_at, u.full_name AS created_by_name
     FROM employee_job_histories h LEFT JOIN users u ON u.id = h.created_by
     WHERE h.employee_change_id IS NULL
       ${employeeIds ? `AND h.employee_id IN (${employeeIds.map(() => '?').join(',')})` : ''}
     ORDER BY h.effective_date, h.id`,
    employeeIds ?? [],
    conn,
  );
}

function decisionEvent(c: DecisionRow): ChangeEvent {
  return { key: `c${c.id}`, effective_date: c.effective_date, status: c.status, changes: c.changes ?? {}, seq: seqOf(c.created_at, c.id) };
}

function historyEvent(h: HistoryRow): ChangeEvent {
  return { key: `h${h.id}`, effective_date: h.effective_date, status: 'applied', changes: legacyHistoryChangeSet(h), seq: seqOf(h.created_at, h.id) };
}

/** Tat ca su kien thay doi, nhom theo nhan vien */
async function loadEvents(employeeIds: number[] | null, conn: Queryable): Promise<Map<number, ChangeEvent[]>> {
  const [decisions, histories] = await Promise.all([loadDecisions(employeeIds, conn), loadHistories(employeeIds, conn)]);
  const map = new Map<number, ChangeEvent[]>();
  const push = (employeeId: number, e: ChangeEvent): void => {
    const list = map.get(employeeId) ?? [];
    list.push(e);
    map.set(employeeId, list);
  };
  for (const c of decisions) push(c.employee_id, decisionEvent(c));
  for (const h of histories) push(h.employee_id, historyEvent(h));
  return map;
}

/* ------------------------------------------------------------------ */
/* Hien thi gia tri                                                    */
/* ------------------------------------------------------------------ */

type Labeler = (field: TrackedField, value: TrackedValue) => string;

/** Tao ham dich gia tri -> nhan (ten phong ban, chuc vu, quan ly...) voi 1 lan truy van moi loai */
async function createLabeler(values: { field: TrackedField; value: TrackedValue }[], conn: Queryable = getPool()): Promise<Labeler> {
  const ids = (field: TrackedField): number[] =>
    Array.from(new Set(values.filter((v) => v.field === field && v.value !== null).map((v) => Number(v.value))));
  const names = async (table: string, column: string, list: number[]): Promise<Map<number, string>> => {
    if (list.length === 0) return new Map();
    const rows = await query<{ id: number; name: string }>(
      `SELECT id, ${column} AS name FROM ${table} WHERE id IN (${list.map(() => '?').join(',')})`,
      list,
      conn,
    );
    return new Map(rows.map((r) => [r.id, r.name]));
  };
  const [departments, positions, managers] = await Promise.all([
    names('departments', 'name', ids('department_id')),
    names('positions', 'name', ids('position_id')),
    names('employees', 'full_name', ids('manager_id')),
  ]);
  return (field, value) => {
    if (value === null) {
      if (field === 'insurance_salary') return 'Theo lương cơ bản';
      if (field === 'manager_id') return 'Không có';
      return '—';
    }
    switch (field) {
      case 'department_id':
        return departments.get(Number(value)) ?? `#${value}`;
      case 'position_id':
        return positions.get(Number(value)) ?? `#${value}`;
      case 'manager_id':
        return managers.get(Number(value)) ?? `#${value}`;
      case 'base_salary':
      case 'insurance_salary':
        return formatNumber(Number(value));
      case 'employment_type':
        return EMPLOYMENT_TYPE_LABELS[value as EmploymentType] ?? String(value);
      case 'status':
        return EMPLOYEE_STATUS_LABELS[value as EmployeeStatus] ?? String(value);
    }
  };
}

function changeValues(changes: ChangeSet): { field: TrackedField; value: TrackedValue }[] {
  return changedFields(changes).flatMap((f) => [
    { field: f, value: changes[f]!.from },
    { field: f, value: changes[f]!.to },
  ]);
}

function snapshotValues(s: TrackedSnapshot): { field: TrackedField; value: TrackedValue }[] {
  return TRACKED_FIELDS.map((f) => ({ field: f, value: s[f] }));
}

function displayChanges(changes: ChangeSet, label: Labeler): DisplayFieldChange[] {
  return changedFields(changes).map((f) => ({
    field: f,
    label: TRACKED_FIELD_LABELS[f],
    from: changes[f]!.from === null && f !== 'insurance_salary' && f !== 'manager_id' ? '' : label(f, changes[f]!.from),
    to: label(f, changes[f]!.to),
  }));
}

/** Dong lich su cu -> tap thay doi de hien thi (dong tiep nhan chi co gia tri moi) */
function historyDisplaySet(h: HistoryRow): ChangeSet {
  const out: ChangeSet = {};
  const pairs: [TrackedField, unknown, unknown][] = [
    ['department_id', h.from_department_id, h.to_department_id],
    ['position_id', h.from_position_id, h.to_position_id],
    ['base_salary', h.old_salary, h.new_salary],
  ];
  for (const [f, from, to] of pairs) {
    const a = h.change_type === 'hire' ? null : normalizeValue(f, from);
    const b = normalizeValue(f, to);
    if (b === null || a === b) continue;
    out[f] = { from: a, to: b };
  }
  return out;
}

/** Noi dung thay doi dang van ban: "Phòng ban: A → B; Lương cơ bản: 15.000.000 → 18.000.000" */
function changesText(list: DisplayFieldChange[]): string {
  return list.map((c) => `${c.label}: ${c.from ? `${c.from} → ` : ''}${c.to}`).join('; ');
}

/* ------------------------------------------------------------------ */
/* Dong thoi gian                                                      */
/* ------------------------------------------------------------------ */

export async function listEmployeeTimeline(employeeId: number, opts: { includeSalary: boolean }): Promise<TimelineItem[]> {
  const conn = getPool();
  const [decisions, histories] = await Promise.all([loadDecisions([employeeId], conn), loadHistories([employeeId], conn)]);
  const historySets = new Map(histories.map((h) => [h.id, historyDisplaySet(h)]));
  const label = await createLabeler(
    [...decisions.flatMap((c) => changeValues(c.changes ?? {})), ...histories.flatMap((h) => changeValues(historySets.get(h.id) ?? {}))],
    conn,
  );
  const visible = (list: DisplayFieldChange[]): { changes: DisplayFieldChange[]; salary_hidden: boolean } => {
    if (opts.includeSalary) return { changes: list, salary_hidden: false };
    const kept = list.filter((c) => !SALARY_FIELDS.includes(c.field));
    return { changes: kept, salary_hidden: kept.length < list.length };
  };

  const items: (TimelineItem & { seq: number })[] = [
    ...decisions.map((c) => ({
      key: `c${c.id}`,
      source: 'decision' as const,
      id: c.id,
      type_label: EMPLOYEE_CHANGE_TYPE_LABELS[c.change_type],
      tone: DECISION_TONES[c.change_type],
      status: c.status,
      effective_date: c.effective_date,
      decision_no: c.decision_no,
      decision_date: c.decision_date,
      note: c.note,
      attachment_url: c.attachment_url,
      created_by_name: c.created_by_name,
      cancel_reason: c.cancel_reason,
      ...visible(displayChanges(c.changes ?? {}, label)),
      seq: seqOf(c.created_at, c.id),
    })),
    ...histories.map((h) => ({
      key: `h${h.id}`,
      source: 'history' as const,
      id: h.id,
      type_label: JOB_CHANGE_TYPE_LABELS[h.change_type],
      tone: HISTORY_TONES[h.change_type],
      status: 'applied' as const,
      effective_date: h.effective_date,
      decision_no: h.decision_no,
      decision_date: null,
      note: h.note,
      attachment_url: null,
      created_by_name: h.created_by_name,
      cancel_reason: null,
      ...visible(displayChanges(historySets.get(h.id) ?? {}, label)),
      seq: seqOf(h.created_at, h.id),
    })),
  ];
  items.sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.seq - a.seq);
  return items.map(({ seq: _seq, ...item }) => item);
}

/* ------------------------------------------------------------------ */
/* Tao / ap dung / huy quyet dinh                                      */
/* ------------------------------------------------------------------ */

/** Kiem tra phong ban, chuc vu, quan ly ton tai va hop le */
async function assertReferences(employeeId: number, values: EmployeeChangeInput['values'], conn: Queryable): Promise<void> {
  const exists = async (table: string, id: number, extra = ''): Promise<boolean> =>
    Boolean(await queryOne(`SELECT id FROM ${table} WHERE id = ?${extra}`, [id], conn));
  const details: Record<string, string[]> = {};
  if (values.department_id && !(await exists('departments', values.department_id))) details['values.department_id'] = ['Phòng ban không tồn tại'];
  if (values.position_id && !(await exists('positions', values.position_id))) details['values.position_id'] = ['Chức vụ không tồn tại'];
  if (values.manager_id) {
    if (values.manager_id === employeeId) details['values.manager_id'] = ['Nhân viên không thể là quản lý của chính mình'];
    else if (!(await exists('employees', values.manager_id, ' AND deleted_at IS NULL'))) details['values.manager_id'] = ['Người quản lý không tồn tại'];
  }
  if (Object.keys(details).length) throw new AppError('Dữ liệu không hợp lệ', 422, details);
}

export interface CreateChangeResult {
  id: number;
  status: 'scheduled' | 'applied';
}

/**
 * Tao quyet dinh. `from` = gia tri tai ngay hieu luc (da tinh cac quyet dinh dang cho truoc ngay do).
 * Ngay hieu luc <= hom nay -> ap dung ngay; nguoc lai -> lich cho hieu luc.
 */
export async function createEmployeeChange(
  employeeId: number,
  input: EmployeeChangeInput,
  user: SessionUser,
  req?: NextRequest,
): Promise<CreateChangeResult> {
  const today = todayString();
  return transaction(async (conn) => {
    const emp = await getTrackedEmployee(employeeId, conn, true);
    await assertReferences(employeeId, input.values, conn);
    const current = snapshotOf(emp);
    const events = (await loadEvents([employeeId], conn)).get(employeeId) ?? [];
    const immediate = input.effective_date <= today;
    const base = immediate ? current : reconstructAsOf(current, events, input.effective_date);
    const changes = buildChangeSet(base, input.values);
    if (changedFields(changes).length === 0) {
      throw new AppError('Quyết định không có thay đổi nào so với hồ sơ tại ngày hiệu lực', 422);
    }

    const conflicts = detectConflicts(events, { effective_date: input.effective_date, changes });
    if (conflicts.length) {
      const details: Record<string, string[]> = {};
      for (const c of conflicts) {
        const msg =
          c.reason === 'same_day_scheduled'
            ? `Đã có quyết định khác thay đổi ${TRACKED_FIELD_LABELS[c.field].toLowerCase()} hiệu lực cùng ngày ${formatDate(c.effective_date)}`
            : `${TRACKED_FIELD_LABELS[c.field]} đã có thay đổi hiệu lực sau ngày này (${formatDate(c.effective_date)}). Quyết định lùi ngày sẽ ghi đè giá trị mới hơn`;
        (details[`values.${c.field}`] ??= []).push(msg);
      }
      throw new AppError('Quyết định bị trùng với thay đổi khác', 409, details);
    }

    const id = await insertRow(
      'employee_changes',
      {
        employee_id: employeeId,
        change_type: input.change_type,
        decision_no: input.decision_no,
        decision_date: input.decision_date,
        effective_date: input.effective_date,
        changes: JSON.stringify(changes),
        status: 'scheduled',
        note: input.note,
        attachment_url: input.attachment_url,
        created_by: user.id,
      },
      conn,
    );
    await writeAudit(
      {
        user,
        action: 'create',
        entity: 'employee_change',
        entityId: id,
        description: `${EMPLOYEE_CHANGE_TYPE_LABELS[input.change_type]} cho ${emp.full_name}, hiệu lực ${formatDate(input.effective_date)}`,
        changes: { employee_id: employeeId, effective_date: input.effective_date, changes },
        req,
      },
      conn,
    );
    if (immediate) {
      await applyScheduledChange(conn, id, user, today);
      return { id, status: 'applied' };
    }
    return { id, status: 'scheduled' };
  });
}

/**
 * Ap dung 1 quyet dinh dang cho (trong transaction cua nguoi goi).
 * Idempotent: khoa dong quyet dinh, chi xu ly khi con 'scheduled'; tra ve false neu da xu ly truoc do.
 */
async function applyScheduledChange(conn: Queryable, changeId: number, actor: SessionUser | null, today: string): Promise<boolean> {
  const change = await queryOne<EmployeeChange>(
    `SELECT * FROM employee_changes WHERE id = ? AND status = 'scheduled' AND effective_date <= ? FOR UPDATE`,
    [changeId, today],
    conn,
  );
  if (!change) return false;

  const emp = await queryOne<EmployeeTrackedRow>(
    `SELECT e.id, e.full_name, e.hire_date, e.termination_date, ${TRACKED_COLUMNS}
     FROM employees e WHERE e.id = ? AND e.deleted_at IS NULL FOR UPDATE`,
    [change.employee_id],
    conn,
  );
  if (!emp) {
    await execute(
      `UPDATE employee_changes SET status = 'cancelled', cancelled_at = NOW(), cancel_reason = ? WHERE id = ?`,
      ['Hồ sơ nhân viên đã bị xóa', changeId],
      conn,
    );
    return false;
  }

  const current = snapshotOf(emp);
  // `from` lay lai theo gia tri thuc te ngay truoc khi ap dung -> dung lai qua khu luon chinh xac
  const changes = rebaseChangeSet(change.changes ?? {}, current);
  const patch: Record<string, TrackedValue> = {};
  for (const f of changedFields(changes)) patch[f] = changes[f]!.to;
  const leaving = changes.status && ['resigned', 'terminated'].includes(String(changes.status.to));
  if (leaving && !emp.termination_date) patch.termination_date = change.effective_date;
  if (Object.keys(patch).length) await updateRow('employees', emp.id, patch, conn);

  await execute(
    `UPDATE employee_changes SET status = 'applied', applied_at = NOW(), changes = ? WHERE id = ?`,
    [JSON.stringify(changes), changeId],
    conn,
  );

  // Ghi dong qua trinh cong tac lien ket (cho bao cao BHXH va cac module doc bang cu)
  if (changes.department_id || changes.position_id || changes.base_salary || leaving) {
    const after = { ...current, ...patch };
    await insertRow(
      'employee_job_histories',
      {
        employee_id: emp.id,
        employee_change_id: changeId,
        change_type: leaving ? 'termination' : JOB_TYPE_OF[change.change_type],
        effective_date: change.effective_date,
        decision_no: change.decision_no,
        from_department_id: current.department_id,
        to_department_id: after.department_id,
        from_position_id: current.position_id,
        to_position_id: after.position_id,
        old_salary: current.base_salary,
        new_salary: after.base_salary,
        note: change.note ?? `Áp dụng quyết định ${EMPLOYEE_CHANGE_TYPE_LABELS[change.change_type].toLowerCase()}`,
        created_by: change.created_by,
      },
      conn,
    );
  }

  const label = await createLabeler(changeValues(changes), conn);
  const summary = changesText(displayChanges(changes, label));
  const decision = change.decision_no ? ` (QĐ số ${change.decision_no})` : '';
  await writeAudit(
    {
      user: actor,
      action: 'apply',
      entity: 'employee_change',
      entityId: changeId,
      description: `Áp dụng quyết định${decision} cho ${emp.full_name}: ${summary || 'không còn khác biệt'}`,
      changes: { employee_id: emp.id, effective_date: change.effective_date, changes },
    },
    conn,
  );
  const typeLabel = EMPLOYEE_CHANGE_TYPE_LABELS[change.change_type];
  await notifyEmployee(
    emp.id,
    {
      title: `Quyết định ${typeLabel.toLowerCase()} đã có hiệu lực`,
      message: `Quyết định${decision} có hiệu lực từ ngày ${formatDate(change.effective_date)}.${summary ? `\n${summary}` : ''}`,
      link: '/profile',
      type: 'info',
    },
    conn,
  );
  await notifyUsersWithPermission(
    'employees',
    'manage',
    {
      title: `Đã áp dụng quyết định: ${emp.full_name}`,
      message: `${typeLabel}${decision}, hiệu lực từ ${formatDate(change.effective_date)}.${summary ? `\n${summary}` : ''}`,
      link: `/employees/${emp.id}/history`,
      type: 'info',
      email: false,
    },
    conn,
  );
  return true;
}

export interface ApplyDueResult {
  due: number;
  applied: number;
  failed: number;
}

/**
 * Ap dung moi quyet dinh den han (ngay hieu luc <= today). Dung cho tac vu hang ngay.
 * Idempotent: moi quyet dinh xu ly trong transaction rieng va chi khi con 'scheduled' -> chay lai khong ap dung trung;
 * 1 quyet dinh loi khong chan cac quyet dinh khac.
 */
export async function applyDueEmployeeChanges(today: string = todayString()): Promise<ApplyDueResult> {
  const due = await query<{ id: number }>(
    `SELECT id FROM employee_changes WHERE status = 'scheduled' AND effective_date <= ? ORDER BY effective_date, id`,
    [today],
  );
  let applied = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      if (await transaction((conn) => applyScheduledChange(conn, id, null, today))) applied++;
    } catch (err) {
      failed++;
      console.error(`[EMPLOYEE_CHANGE] Khong ap dung duoc quyet dinh #${id}`, err);
    }
  }
  return { due: due.length, applied, failed };
}

/** Huy quyet dinh dang cho hieu luc */
export async function cancelEmployeeChange(
  employeeId: number,
  changeId: number,
  reason: string | null,
  user: SessionUser,
  req?: NextRequest,
): Promise<void> {
  await transaction(async (conn) => {
    const change = await queryOne<EmployeeChange>(
      'SELECT * FROM employee_changes WHERE id = ? AND employee_id = ? FOR UPDATE',
      [changeId, employeeId],
      conn,
    );
    if (!change) throw new NotFoundError('Quyết định');
    if (change.status !== 'scheduled') throw new AppError('Chỉ hủy được quyết định đang chờ hiệu lực', 409);
    await execute(
      `UPDATE employee_changes SET status = 'cancelled', cancelled_by = ?, cancelled_at = NOW(), cancel_reason = ? WHERE id = ?`,
      [user.id, reason, changeId],
      conn,
    );
    await writeAudit(
      {
        user,
        action: 'cancel',
        entity: 'employee_change',
        entityId: changeId,
        description: `Hủy quyết định ${EMPLOYEE_CHANGE_TYPE_LABELS[change.change_type].toLowerCase()} hiệu lực ${formatDate(change.effective_date)}`,
        changes: { employee_id: employeeId, cancel_reason: reason },
        req,
      },
      conn,
    );
  });
}

/* ------------------------------------------------------------------ */
/* Xem lai theo thoi gian                                              */
/* ------------------------------------------------------------------ */

/**
 * Ho so (cac truong duoc theo doi) tai ngay `date`: qua khu = hoan tac thay doi sau ngay do;
 * tuong lai = ap them cac quyet dinh dang cho hieu luc truoc hoac dung ngay do.
 */
export async function getEmployeeAsOf(employeeId: number, date: string, opts: { includeSalary?: boolean } = {}): Promise<EmployeeAsOf> {
  const conn = getPool();
  const today = todayString();
  const emp = await getTrackedEmployee(employeeId, conn);
  const current = snapshotOf(emp);
  const events = (await loadEvents([employeeId], conn)).get(employeeId) ?? [];
  // "Hom nay" cung dung lai (co the con quyet dinh den han ma tac vu chua chay)
  const currentView = reconstructAsOf(current, events, today);
  const snapshot = reconstructAsOf(current, events, date);
  const fields = opts.includeSalary ? TRACKED_FIELDS : TRACKED_FIELDS.filter((f) => !SALARY_FIELDS.includes(f));
  const label = await createLabeler([...snapshotValues(snapshot), ...snapshotValues(currentView)], conn);
  const display = {} as Record<TrackedField, string>;
  const currentDisplay = {} as Record<TrackedField, string>;
  for (const f of TRACKED_FIELDS) {
    const hidden = !fields.includes(f);
    display[f] = hidden ? '' : label(f, snapshot[f]);
    currentDisplay[f] = hidden ? '' : label(f, currentView[f]);
  }
  const diff = diffSnapshots(snapshot, currentView, fields);
  if (!opts.includeSalary) {
    // Khong tra ve gia tri luong cho nguoi khong co quyen xem
    for (const f of SALARY_FIELDS) {
      snapshot[f] = null;
      currentView[f] = null;
    }
  }
  return {
    employee_id: employeeId,
    date,
    today,
    mode: date < today ? 'past' : date > today ? 'future' : 'today',
    snapshot,
    current: currentView,
    diff,
    display,
    current_display: currentDisplay,
    employed: isEmployedAsOf(emp, snapshot, date),
  };
}

/** So sanh 2 ho so (snapshot) - tien ich cho giao dien / bao cao */
export function diffEmployee(a: TrackedSnapshot, b: TrackedSnapshot) {
  return diffSnapshots(a, b);
}

/**
 * Vi tri cua moi nhan vien (phong ban, chuc vu, quan ly) tai ngay `date` - dung cho so do to chuc.
 * Chi gom nhan vien dang lam viec tai ngay do (da vao lam, chua nghi).
 */
export async function getOrgAsOf(date: string): Promise<OrgPlacement[]> {
  const conn = getPool();
  const [employees, events, departments, positions] = await Promise.all([
    query<EmployeeTrackedRow>(
      `SELECT e.id, e.full_name, e.hire_date, e.termination_date, ${TRACKED_COLUMNS} FROM employees e WHERE e.deleted_at IS NULL`,
      [],
      conn,
    ),
    loadEvents(null, conn),
    query<{ id: number; name: string }>('SELECT id, name FROM departments', [], conn),
    query<{ id: number; name: string; level: number }>('SELECT id, name, level FROM positions', [], conn),
  ]);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const pos = new Map(positions.map((p) => [p.id, p]));
  const out: OrgPlacement[] = [];
  for (const e of employees) {
    const s = reconstructAsOf(snapshotOf(e), events.get(e.id) ?? [], date);
    if (!isEmployedAsOf(e, s, date)) continue;
    const p = s.position_id !== null ? pos.get(Number(s.position_id)) : undefined;
    out.push({
      id: e.id,
      full_name: e.full_name,
      department_id: s.department_id as number | null,
      department_name: s.department_id !== null ? (deptName.get(Number(s.department_id)) ?? null) : null,
      position_id: s.position_id as number | null,
      position_name: p?.name ?? null,
      position_level: p?.level ?? null,
      manager_id: s.manager_id as number | null,
    });
  }
  return out;
}

/** So quyet dinh dang cho hieu luc cua nhan vien (hien tren trang tong quan) */
export async function countScheduledChanges(employeeId: number): Promise<number> {
  const rows = await query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employee_changes WHERE employee_id = ? AND status = 'scheduled'`,
    [employeeId],
  );
  return Number(rows[0]?.n ?? 0);
}
