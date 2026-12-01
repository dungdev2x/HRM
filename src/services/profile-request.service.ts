import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, insertRow, paginate, query, queryOne, transaction, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee, notifyUser, type NotifyInput } from '@/lib/notify';
import { can, SUPER_ADMIN_ROLE, type Module } from '@/lib/permissions';
import type { EmployeeDependent, Paginated, SessionUser } from '@/types';
import {
  PROFILE_EDITABLE_FIELDS,
  PROFILE_FIELD_LABELS,
  type DependentChange,
  type ProfileChangeRequestWithNames,
  type ProfileChanges,
  type ProfileEditableField,
} from '@/types/selfservice';
import type { ProfileRequestInput, ProfileReviewInput } from '@/validations/profile-request';

const SELECT_REQUEST = `
  SELECT r.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, u.full_name AS reviewer_name
  FROM profile_change_requests r
  JOIN employees e ON e.id = r.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN users u ON u.id = r.reviewer_user_id`;

/** Gia tri hien tai cac truong duoc phep sua cua 1 nhan vien (dang chuoi de so sanh / hien thi) */
export type EditableProfile = Record<ProfileEditableField, string | null>;

export async function getEditableProfile(employeeId: number): Promise<EditableProfile> {
  const row = await queryOne<Record<string, unknown>>(
    `SELECT ${PROFILE_EDITABLE_FIELDS.join(', ')} FROM employees WHERE id = ? AND deleted_at IS NULL`,
    [employeeId],
  );
  if (!row) throw new NotFoundError('Nhân viên');
  const out = {} as EditableProfile;
  for (const f of PROFILE_EDITABLE_FIELDS) {
    const v = row[f];
    out[f] = v === null || v === undefined || v === '' ? null : String(v);
  }
  return out;
}

export async function listEmployeeDependents(employeeId: number): Promise<EmployeeDependent[]> {
  return query<EmployeeDependent>('SELECT * FROM employee_dependents WHERE employee_id = ? ORDER BY id', [employeeId]);
}

/** Nguoi xem duoc duyet tat ca de nghi */
export function canReviewProfileRequests(user: SessionUser): boolean {
  return can(user.role, 'profile_requests', 'manage');
}

/** Gui thong bao toi moi nguoi dung co quyen quan ly module (theo phan quyen dong) */
async function notifyModuleManagers(module: Module, input: NotifyInput, conn?: PoolConnection): Promise<void> {
  const users = await query<{ id: number }>(
    `SELECT DISTINCT u.id FROM users u
     LEFT JOIN roles r ON r.code = u.role
     LEFT JOIN role_permissions rp ON rp.role_id = r.id AND rp.module = ? AND rp.action = 'manage'
     WHERE u.is_active = 1 AND (u.role = ? OR rp.role_id IS NOT NULL)`,
    [module, SUPER_ADMIN_ROLE],
    conn,
  );
  for (const u of users) await notifyUser(u.id, input, conn);
}

export interface ProfileRequestFilter {
  status?: string;
  search?: string;
  employee_id?: number;
}

export async function listProfileRequests(
  user: SessionUser,
  filter: ProfileRequestFilter,
  page: number,
  pageSize: number,
): Promise<Paginated<ProfileChangeRequestWithNames>> {
  const w = new WhereBuilder();
  if (!canReviewProfileRequests(user)) w.raw('r.employee_id = ?', user.employee_id ?? -1);
  else w.add('r.employee_id = ?', filter.employee_id);
  w.add('r.status = ?', filter.status);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return paginate<ProfileChangeRequestWithNames>(
    `${SELECT_REQUEST} ${w.sql()} ORDER BY (r.status = 'pending') DESC, r.created_at DESC`,
    `SELECT COUNT(*) FROM profile_change_requests r JOIN employees e ON e.id = r.employee_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getProfileRequest(id: number, user: SessionUser): Promise<ProfileChangeRequestWithNames> {
  const row = await queryOne<ProfileChangeRequestWithNames>(`${SELECT_REQUEST} WHERE r.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đề nghị cập nhật hồ sơ');
  if (!canReviewProfileRequests(user) && row.employee_id !== user.employee_id) throw new ForbiddenError();
  return row;
}

/** Nhan vien gui de nghi cap nhat thong tin cua chinh minh */
export async function createProfileRequest(user: SessionUser, input: ProfileRequestInput): Promise<number> {
  if (!user.employee_id) throw new AppError('Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên', 422);
  const employeeId = user.employee_id;
  const pending = await queryOne<{ id: number }>(
    "SELECT id FROM profile_change_requests WHERE employee_id = ? AND status = 'pending' LIMIT 1",
    [employeeId],
  );
  if (pending) throw new ConflictError('Bạn đang có một đề nghị chờ duyệt. Vui lòng chờ duyệt hoặc hủy đề nghị đó trước.');

  // Chi giu cac truong that su thay doi so voi ho so hien tai
  const current = await getEditableProfile(employeeId);
  const changes: ProfileChanges = {};
  for (const [field, value] of Object.entries(input.changes)) {
    const f = field as ProfileEditableField;
    if ((current[f] ?? null) !== (value ?? null)) changes[f] = { old: current[f], new: value };
  }

  const deps = await listEmployeeDependents(employeeId);
  const dependents: DependentChange[] = [
    ...input.dependents_add.map((data) => ({ action: 'add' as const, data })),
    ...input.dependents_remove.map((depId) => {
      const dep = deps.find((d) => d.id === depId);
      if (!dep) throw new AppError('Người phụ thuộc không tồn tại', 422);
      return { action: 'remove' as const, dependent_id: depId, full_name: dep.full_name };
    }),
  ];
  if (Object.keys(changes).length === 0 && dependents.length === 0) {
    throw new AppError('Bạn chưa thay đổi thông tin nào so với hồ sơ hiện tại', 422, { changes: ['Không có thay đổi'] });
  }

  const id = await insertRow('profile_change_requests', {
    employee_id: employeeId,
    changes: JSON.stringify(changes),
    dependents_changes: dependents.length ? JSON.stringify(dependents) : null,
    attachment_url: input.attachment_url,
    reason: input.reason,
  });
  await notifyModuleManagers('profile_requests', {
    title: `${user.full_name} đề nghị cập nhật hồ sơ`,
    message: `${Object.keys(changes).length} trường thông tin${dependents.length ? `, ${dependents.length} thay đổi người phụ thuộc` : ''}`,
    link: `/profile-requests/${id}`,
    type: 'approval',
  });
  return id;
}

export async function cancelProfileRequest(id: number, user: SessionUser): Promise<void> {
  const req = await getProfileRequest(id, user);
  if (req.employee_id !== user.employee_id) throw new ForbiddenError('Chỉ người gửi mới hủy được đề nghị');
  if (req.status !== 'pending') throw new ConflictError('Chỉ hủy được đề nghị đang chờ duyệt');
  await execute("UPDATE profile_change_requests SET status = 'cancelled' WHERE id = ?", [id]);
}

/** Khoa ap dung cua tung muc trong de nghi */
export function changeKeys(changes: ProfileChanges, dependents: DependentChange[] | null): string[] {
  const keys: string[] = Object.keys(changes);
  (dependents ?? []).forEach((d, i) => keys.push(d.action === 'add' ? `add:${i}` : `remove:${d.dependent_id}`));
  return keys;
}

async function applyChanges(
  conn: PoolConnection,
  employeeId: number,
  changes: ProfileChanges,
  dependents: DependentChange[],
  keys: Set<string>,
): Promise<void> {
  const fields = (Object.keys(changes) as ProfileEditableField[]).filter((f) => keys.has(f));
  if (fields.length) {
    await execute(
      `UPDATE employees SET ${fields.map((f) => `\`${f}\` = ?`).join(', ')} WHERE id = ?`,
      [...fields.map((f) => changes[f]?.new ?? null), employeeId],
      conn,
    );
  }
  for (const [i, d] of dependents.entries()) {
    if (d.action === 'add' && keys.has(`add:${i}`)) {
      await insertRow('employee_dependents', { ...d.data, employee_id: employeeId }, conn);
    }
    if (d.action === 'remove' && keys.has(`remove:${d.dependent_id}`)) {
      // Khong xoa cung: ket thuc giam tru gia canh tu hom nay de giu lich su thue
      await execute(
        'UPDATE employee_dependents SET is_tax_dependent = 0, deduction_to = COALESCE(deduction_to, CURDATE()) WHERE id = ? AND employee_id = ?',
        [d.dependent_id, employeeId],
        conn,
      );
    }
  }
}

export interface ReviewResult {
  status: 'approved' | 'rejected';
  applied: string[];
}

/** HR duyet (toan bo hoac tung phan) / tu choi de nghi */
export async function reviewProfileRequest(id: number, user: SessionUser, input: ProfileReviewInput): Promise<ReviewResult> {
  if (!canReviewProfileRequests(user)) throw new ForbiddenError();
  const req = await getProfileRequest(id, user);
  if (req.status !== 'pending') throw new ConflictError('Đề nghị đã được xử lý');
  if (req.employee_id === user.employee_id && user.role !== SUPER_ADMIN_ROLE) {
    throw new ForbiddenError('Không thể tự duyệt đề nghị của chính mình');
  }

  const allKeys = changeKeys(req.changes, req.dependents_changes);
  const applied = input.decision === 'approved' ? (input.fields ?? allKeys).filter((k) => allKeys.includes(k)) : [];
  if (input.decision === 'approved' && applied.length === 0) {
    throw new AppError('Chọn ít nhất một thay đổi để duyệt, hoặc chọn Từ chối', 422);
  }

  await transaction(async (conn) => {
    if (input.decision === 'approved') {
      await applyChanges(conn, req.employee_id, req.changes, req.dependents_changes ?? [], new Set(applied));
    }
    await execute(
      `UPDATE profile_change_requests SET status = ?, applied_fields = ?, reviewer_user_id = ?, reviewed_at = NOW(), review_note = ?
       WHERE id = ?`,
      [input.decision, input.decision === 'approved' ? JSON.stringify(applied) : null, user.id, input.review_note, id],
      conn,
    );
  });

  const partial = input.decision === 'approved' && applied.length < allKeys.length;
  await notifyEmployee(req.employee_id, {
    title:
      input.decision === 'rejected'
        ? 'Đề nghị cập nhật hồ sơ bị từ chối'
        : partial
          ? 'Đề nghị cập nhật hồ sơ được duyệt một phần'
          : 'Đề nghị cập nhật hồ sơ đã được duyệt',
    message: input.review_note ?? undefined,
    link: `/profile-requests/${id}`,
    type: input.decision === 'approved' ? 'success' : 'warning',
  });
  return { status: input.decision, applied };
}

/** Nhan hien thi cua 1 khoa thay doi */
export function changeLabel(key: string, dependents: DependentChange[] | null): string {
  if ((PROFILE_EDITABLE_FIELDS as readonly string[]).includes(key)) return PROFILE_FIELD_LABELS[key as ProfileEditableField];
  if (key.startsWith('add:')) {
    const d = dependents?.[Number(key.slice(4))];
    return d && d.action === 'add' ? `Thêm người phụ thuộc: ${d.data.full_name}` : key;
  }
  if (key.startsWith('remove:')) {
    const d = dependents?.find((x) => x.action === 'remove' && x.dependent_id === Number(key.slice(7)));
    return d && d.action === 'remove' ? `Ngừng giảm trừ: ${d.full_name}` : key;
  }
  return key;
}

export async function countPendingProfileRequests(): Promise<number> {
  const row = await queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM profile_change_requests WHERE status = 'pending'");
  return Number(row?.c ?? 0);
}
