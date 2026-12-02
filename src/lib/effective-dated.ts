/**
 * Logic thuan (khong truy cap DB) cho ho so theo thoi gian - dung chung cho service va unit test.
 *
 * Mo hinh: ban ghi employees luon la trang thai HOM NAY. Moi su kien thay doi luu { from, to }.
 * - Xem qua khu tai ngay D: lay hien tai, hoan tac (gan lai `from`) cac thay doi DA AP DUNG co hieu luc SAU D,
 *   theo thu tu moi nhat truoc.
 * - Xem tuong lai tai ngay D: ap them (gan `to`) cac thay doi DANG CHO co hieu luc <= D, theo thu tu cu nhat truoc.
 * Thay doi da huy bi bo qua.
 */
import {
  TRACKED_FIELDS,
  type ChangeConflict,
  type ChangeEvent,
  type ChangeSet,
  type EmployeeChangeStatus,
  type FieldChange,
  type TrackedField,
  type TrackedSnapshot,
  type TrackedValue,
} from '@/types/employee-change';

const NUMERIC_FIELDS: readonly TrackedField[] = ['department_id', 'position_id', 'manager_id', 'base_salary', 'insurance_salary'];

/** Chuan hoa gia tri (so tu DB co the la chuoi DECIMAL; chuoi rong -> null) */
export function normalizeValue(field: TrackedField, value: unknown): TrackedValue {
  if (value === undefined || value === null || value === '') return null;
  if (NUMERIC_FIELDS.includes(field)) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return String(value);
}

export function sameValue(field: TrackedField, a: unknown, b: unknown): boolean {
  return normalizeValue(field, a) === normalizeValue(field, b);
}

/** Lay cac truong duoc theo doi tu 1 ban ghi employees */
export function snapshotOf(record: Partial<Record<TrackedField, unknown>>): TrackedSnapshot {
  const out = {} as TrackedSnapshot;
  for (const f of TRACKED_FIELDS) out[f] = normalizeValue(f, record[f]);
  return out;
}

/** Cac truong co trong tap thay doi (chi truong hop le, theo thu tu whitelist) */
export function changedFields(changes: ChangeSet): TrackedField[] {
  return TRACKED_FIELDS.filter((f) => changes[f] !== undefined);
}

/** Sap xep su kien theo ngay hieu luc, cung ngay thi theo thu tu tao */
export function compareEvents(a: Pick<ChangeEvent, 'effective_date' | 'seq'>, b: Pick<ChangeEvent, 'effective_date' | 'seq'>): number {
  return a.effective_date.localeCompare(b.effective_date) || a.seq - b.seq;
}

/** Gan gia tri `to` cua tap thay doi len snapshot (tra ve ban moi) */
export function applyChangeSet(snapshot: TrackedSnapshot, changes: ChangeSet): TrackedSnapshot {
  const next = { ...snapshot };
  for (const f of changedFields(changes)) next[f] = normalizeValue(f, (changes[f] as FieldChange).to);
  return next;
}

/** Gan lai gia tri `from` (hoan tac 1 thay doi) */
export function revertChangeSet(snapshot: TrackedSnapshot, changes: ChangeSet): TrackedSnapshot {
  const next = { ...snapshot };
  for (const f of changedFields(changes)) next[f] = normalizeValue(f, (changes[f] as FieldChange).from);
  return next;
}

/**
 * Dung lai cac truong duoc theo doi tai ngay `date`.
 * @param current trang thai hien tai (ban ghi employees)
 * @param events tat ca su kien cua nhan vien (moi trang thai)
 */
export function reconstructAsOf(current: TrackedSnapshot, events: readonly ChangeEvent[], date: string): TrackedSnapshot {
  let state = { ...current };
  const toRevert = events.filter((e) => e.status === 'applied' && e.effective_date > date).sort((a, b) => compareEvents(b, a));
  for (const e of toRevert) state = revertChangeSet(state, e.changes);
  const toApply = events.filter((e) => e.status === 'scheduled' && e.effective_date <= date).sort(compareEvents);
  for (const e of toApply) state = applyChangeSet(state, e.changes);
  return state;
}

/** So sanh 2 snapshot: danh sach truong khac nhau (from = a, to = b) */
export function diffSnapshots(
  a: TrackedSnapshot,
  b: TrackedSnapshot,
  fields: readonly TrackedField[] = TRACKED_FIELDS,
): { field: TrackedField; from: TrackedValue; to: TrackedValue }[] {
  return fields.filter((f) => !sameValue(f, a[f], b[f])).map((f) => ({ field: f, from: a[f], to: b[f] }));
}

/**
 * Tao tap thay doi tu gia tri moi nguoi dung nhap, `from` lay tu trang thai goc.
 * Truong khong doi (to == from) bi loai bo.
 */
export function buildChangeSet(base: TrackedSnapshot, requested: Partial<Record<TrackedField, unknown>>): ChangeSet {
  const out: ChangeSet = {};
  for (const f of TRACKED_FIELDS) {
    if (!(f in requested)) continue;
    const to = normalizeValue(f, requested[f]);
    if (to === base[f]) continue;
    out[f] = { from: base[f], to };
  }
  return out;
}

/** Cap nhat `from` theo gia tri thuc te ngay truoc khi ap dung (bo truong da trung gia tri dich) */
export function rebaseChangeSet(changes: ChangeSet, current: TrackedSnapshot): ChangeSet {
  const out: ChangeSet = {};
  for (const f of changedFields(changes)) {
    const to = normalizeValue(f, (changes[f] as FieldChange).to);
    if (to === current[f]) continue;
    out[f] = { from: current[f], to };
  }
  return out;
}

/**
 * Phat hien xung dot cho quyet dinh moi:
 * - same_day_scheduled: da co quyet dinh dang cho hieu luc cung ngay, cung truong
 * - later_applied: quyet dinh hieu luc lui ngay trong khi truong do da co thay doi ap dung SAU ngay nay
 *   (ap dung se ghi de gia tri moi hon)
 */
export function detectConflicts(
  events: readonly ChangeEvent[],
  candidate: { effective_date: string; changes: ChangeSet },
): ChangeConflict[] {
  const fields = changedFields(candidate.changes);
  const out: ChangeConflict[] = [];
  for (const e of events) {
    let reason: ChangeConflict['reason'] | null = null;
    if (e.status === 'scheduled' && e.effective_date === candidate.effective_date) reason = 'same_day_scheduled';
    else if (e.status === 'applied' && e.effective_date > candidate.effective_date) reason = 'later_applied';
    if (!reason) continue;
    for (const f of fields) {
      if (e.changes[f] !== undefined) out.push({ field: f, effective_date: e.effective_date, key: e.key, reason });
    }
  }
  return out;
}

/** Quyet dinh den han ap dung: dang cho va ngay hieu luc <= hom nay, cu nhat truoc */
export function selectDueChanges<T extends { status: EmployeeChangeStatus; effective_date: string; id: number }>(
  changes: readonly T[],
  today: string,
): T[] {
  return changes
    .filter((c) => c.status === 'scheduled' && c.effective_date <= today)
    .sort((a, b) => a.effective_date.localeCompare(b.effective_date) || a.id - b.id);
}

const INACTIVE_STATUSES = ['resigned', 'terminated'];

/**
 * Nhan vien co dang lam viec tai ngay `date` khong.
 * Trang thai nghi viec hien tai nhung ngay nghi viec con sau `date` -> van dang lam (xem qua khu).
 */
export function isEmployedAsOf(
  employee: { hire_date: string; termination_date: string | null },
  snapshot: TrackedSnapshot,
  date: string,
): boolean {
  if (employee.hire_date > date) return false;
  if (employee.termination_date && employee.termination_date <= date) return false;
  if (INACTIVE_STATUSES.includes(String(snapshot.status))) {
    return Boolean(employee.termination_date && employee.termination_date > date);
  }
  return true;
}

/**
 * Chuyen 1 dong qua trinh cong tac cu (employee_job_histories) thanh tap thay doi.
 * Chi lay truong co du ca gia tri cu va moi va thuc su khac nhau; dong 'hire' (tiep nhan) khong co gia tri cu.
 */
export function legacyHistoryChangeSet(row: {
  change_type: string;
  from_department_id: number | null;
  to_department_id: number | null;
  from_position_id: number | null;
  to_position_id: number | null;
  old_salary: number | string | null;
  new_salary: number | string | null;
}): ChangeSet {
  if (row.change_type === 'hire') return {};
  const out: ChangeSet = {};
  const pairs: [TrackedField, unknown, unknown][] = [
    ['department_id', row.from_department_id, row.to_department_id],
    ['position_id', row.from_position_id, row.to_position_id],
    ['base_salary', row.old_salary, row.new_salary],
  ];
  for (const [f, from, to] of pairs) {
    const a = normalizeValue(f, from);
    const b = normalizeValue(f, to);
    if (a !== null && b !== null && a !== b) out[f] = { from: a, to: b };
  }
  return out;
}

/** So ngay tu `from` den `to` (YYYY-MM-DD), am neu `to` truoc `from` */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}
