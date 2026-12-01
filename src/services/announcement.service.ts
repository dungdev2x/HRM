import 'server-only';
import { deleteRow, execute, insertRow, paginate, query, queryOne, updateRow, WhereBuilder } from '@/lib/db';
import { ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyAllUsers, notifyUser } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { type AnnouncementWithNames, type Paginated, type SessionUser } from '@/types';
import type { AnnouncementInput } from '@/validations/announcement';

const SELECT_ANNOUNCEMENT = `
  SELECT a.*, d.name AS department_name, u.full_name AS creator_name
  FROM announcements a
  LEFT JOIN departments d ON d.id = a.department_id
  LEFT JOIN users u ON u.id = a.created_by`;

const ORDER_BY = `ORDER BY a.is_pinned DESC,
  FIELD(a.priority, 'urgent', 'high', 'normal', 'low'),
  COALESCE(a.published_at, a.created_at) DESC`;

/** Phong ban cua nguoi dung (qua ho so nhan vien) */
async function getUserDepartmentId(user: SessionUser): Promise<number | null> {
  if (!user.employee_id) return null;
  const row = await queryOne<{ department_id: number | null }>('SELECT department_id FROM employees WHERE id = ?', [user.employee_id]);
  return row?.department_id ?? null;
}

/** Them dieu kien "dang hien thi voi nguoi dung" vao WhereBuilder */
async function applyVisibility(w: WhereBuilder, user: SessionUser): Promise<void> {
  const departmentId = await getUserDepartmentId(user);
  w.raw('a.published_at IS NOT NULL AND a.published_at <= NOW()');
  w.raw('(a.expires_at IS NULL OR a.expires_at > NOW())');
  if (departmentId) w.raw('(a.department_id IS NULL OR a.department_id = ?)', departmentId);
  else w.raw('a.department_id IS NULL');
}

/**
 * Thong bao dang hien thi voi nguoi dung (da dang, chua het han, gui toan cong ty hoac phong ban cua ho).
 * Dung cho dashboard.
 */
export async function listVisibleAnnouncements(user: SessionUser, limit: number): Promise<AnnouncementWithNames[]> {
  const w = new WhereBuilder();
  await applyVisibility(w, user);
  return query<AnnouncementWithNames>(`${SELECT_ANNOUNCEMENT} ${w.sql()} ${ORDER_BY} LIMIT ?`, [
    ...w.params,
    Math.max(1, Math.min(limit, 100)),
  ]);
}

export interface AnnouncementFilter {
  search?: string;
  category?: string;
  /** 'published' | 'draft' | 'expired' (chi HR) */
  state?: string;
  page?: number;
  pageSize?: number;
}

/** Danh sach thong bao: HR thay toan bo (ke ca nhap), nguoi khac chi thay thong bao dang hien thi */
export async function listAnnouncements(user: SessionUser, filter: AnnouncementFilter = {}): Promise<Paginated<AnnouncementWithNames>> {
  const w = new WhereBuilder();
  if (can(user.role, 'announcements', 'manage')) {
    if (filter.state === 'draft') w.raw('(a.published_at IS NULL OR a.published_at > NOW())');
    if (filter.state === 'published') w.raw('a.published_at <= NOW() AND (a.expires_at IS NULL OR a.expires_at > NOW())');
    if (filter.state === 'expired') w.raw('a.expires_at IS NOT NULL AND a.expires_at <= NOW()');
  } else {
    await applyVisibility(w, user);
  }
  w.like(['a.title', 'a.content'], filter.search);
  w.add('a.category = ?', filter.category);
  return paginate<AnnouncementWithNames>(
    `${SELECT_ANNOUNCEMENT} ${w.sql()} ${ORDER_BY}`,
    `SELECT COUNT(*) FROM announcements a ${w.sql()}`,
    w.params,
    filter.page ?? 1,
    filter.pageSize ?? 15,
  );
}

export async function getAnnouncement(id: number): Promise<AnnouncementWithNames> {
  const row = await queryOne<AnnouncementWithNames>(`${SELECT_ANNOUNCEMENT} WHERE a.id = ?`, [id]);
  if (!row) throw new NotFoundError('Thông báo');
  return row;
}

/** Lay thong bao, kiem tra nguoi dung co duoc xem khong */
export async function getAnnouncementForUser(id: number, user: SessionUser): Promise<AnnouncementWithNames> {
  const row = await getAnnouncement(id);
  if (can(user.role, 'announcements', 'manage')) return row;
  const w = new WhereBuilder();
  w.raw('a.id = ?', id);
  await applyVisibility(w, user);
  const visible = await queryOne<{ id: number }>(`SELECT a.id FROM announcements a ${w.sql()}`, w.params);
  if (!visible) throw new ForbiddenError('Bạn không có quyền xem thông báo này');
  return row;
}

/** Gui thong bao he thong khi dang tin khan cap / uu tien cao */
async function broadcastIfImportant(id: number): Promise<void> {
  const a = await getAnnouncement(id);
  if (!a.published_at || (a.priority !== 'urgent' && a.priority !== 'high' && a.category !== 'urgent')) return;
  const payload = {
    title: a.priority === 'urgent' || a.category === 'urgent' ? `[Khẩn] ${a.title}` : a.title,
    message: a.content.slice(0, 200),
    link: `/announcements/${a.id}`,
    type: 'warning' as const,
  };
  if (!a.department_id) {
    await notifyAllUsers(payload);
    return;
  }
  const users = await query<{ id: number }>(
    `SELECT u.id FROM users u JOIN employees e ON e.id = u.employee_id
     WHERE u.is_active = 1 AND e.department_id = ?`,
    [a.department_id],
  );
  for (const u of users) await notifyUser(u.id, payload);
}

export async function createAnnouncement(input: AnnouncementInput, user: SessionUser): Promise<number> {
  const id = await insertRow('announcements', { ...input, created_by: user.id });
  await broadcastIfImportant(id);
  return id;
}

export async function updateAnnouncement(id: number, input: AnnouncementInput): Promise<void> {
  const before = await getAnnouncement(id);
  await updateRow('announcements', id, { ...input });
  if (!before.published_at && input.published_at) await broadcastIfImportant(id);
}

/** Dang ngay (neu chua dang) hoac go xuong (unpublish) */
export async function togglePublish(id: number, publish: boolean): Promise<void> {
  const a = await getAnnouncement(id);
  if (publish) {
    await execute('UPDATE announcements SET published_at = NOW() WHERE id = ?', [id]);
    if (!a.published_at) await broadcastIfImportant(id);
  } else {
    await execute('UPDATE announcements SET published_at = NULL WHERE id = ?', [id]);
  }
}

export async function deleteAnnouncement(id: number): Promise<void> {
  await getAnnouncement(id);
  await deleteRow('announcements', id);
}
