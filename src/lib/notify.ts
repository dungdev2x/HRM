import 'server-only';
import type { NotificationType, Role } from '@/types';
import { execute, getPool, query, type Queryable } from './db';
import { appUrl, escapeHtml, queueEmail, renderEmail } from './mailer';

export interface NotifyInput {
  title: string;
  message?: string;
  link?: string;
  type?: NotificationType;
  /**
   * Gui kem email. Mac dinh: tu dong gui voi loai 'approval' va 'warning'.
   * true = luon gui; false = khong gui (ke ca loai approval/warning).
   * Nguoi dung co the tat nhan email tai trang Ho so.
   */
  email?: boolean;
}

/** Loai thong bao mac dinh gui kem email */
const EMAIL_TYPES: readonly NotificationType[] = ['approval', 'warning'];

function shouldEmail(input: NotifyInput): boolean {
  if (input.email !== undefined) return input.email;
  return EMAIL_TYPES.includes(input.type ?? 'info');
}

/** Xep email vao hang doi (tac vu dinh ky se gui) - khong gui truc tiep trong request */
async function queueNotificationEmail(userId: number, input: NotifyInput, conn: Queryable): Promise<void> {
  const rows = await query<{ email: string; full_name: string; email_enabled: boolean | null }>(
    `SELECT u.email, u.full_name, ns.email_enabled FROM users u
     LEFT JOIN user_notification_settings ns ON ns.user_id = u.id
     WHERE u.id = ? AND u.is_active = 1`,
    [userId],
    conn,
  );
  const u = rows[0];
  if (!u || u.email_enabled === false) return;
  const body = `<p>Xin chào ${escapeHtml(u.full_name)},</p>${input.message ? `<p>${escapeHtml(input.message).replace(/\n/g, '<br>')}</p>` : ''}`;
  await queueEmail(
    {
      to: u.email,
      toName: u.full_name,
      subject: `[HRM] ${input.title}`,
      category: 'notification',
      html: renderEmail(input.title, body, input.link ? { label: 'Xem chi tiết', url: appUrl(input.link) } : undefined),
      text: `${input.title}\n${input.message ?? ''}${input.link ? `\n${appUrl(input.link)}` : ''}`,
    },
    conn,
  );
}

/** Gui thong bao cho 1 user (trong app, kem email neu phu hop) */
export async function notifyUser(userId: number, input: NotifyInput, conn: Queryable = getPool()): Promise<void> {
  await execute(
    'INSERT INTO notifications (user_id, title, message, link, notification_type) VALUES (?, ?, ?, ?, ?)',
    [userId, input.title, input.message ?? null, input.link ?? null, input.type ?? 'info'],
    conn,
  );
  if (shouldEmail(input)) {
    try {
      await queueNotificationEmail(userId, input, conn);
    } catch (err) {
      // Loi email khong duoc lam hong luong nghiep vu chinh
      console.error('[NOTIFY] Khong xep duoc email', err);
    }
  }
}

/** Gui thong bao cho user gan voi ho so nhan vien (neu co tai khoan) */
export async function notifyEmployee(employeeId: number, input: NotifyInput, conn: Queryable = getPool()): Promise<void> {
  const users = await query<{ id: number }>('SELECT id FROM users WHERE employee_id = ? AND is_active = 1', [employeeId], conn);
  for (const u of users) await notifyUser(u.id, input, conn);
}

/** Gui thong bao cho tat ca user co vai tro chi dinh */
export async function notifyRoles(roles: Role[], input: NotifyInput, conn: Queryable = getPool()): Promise<void> {
  if (roles.length === 0) return;
  const users = await query<{ id: number }>(
    `SELECT id FROM users WHERE is_active = 1 AND role IN (${roles.map(() => '?').join(',')})`,
    roles,
    conn,
  );
  for (const u of users) await notifyUser(u.id, input, conn);
}

/**
 * Gui thong bao cho moi user co quyen (module, action) theo bang phan quyen hien tai
 * (vai tro admin luon duoc tinh). Dung khi khong muon gan cung ten vai tro.
 */
export async function notifyUsersWithPermission(
  module: string,
  action: string,
  input: NotifyInput,
  conn: Queryable = getPool(),
): Promise<void> {
  const users = await query<{ id: number }>(
    `SELECT DISTINCT u.id FROM users u
     WHERE u.is_active = 1 AND (
       u.role = 'admin' OR u.role IN (
         SELECT r.code FROM roles r JOIN role_permissions rp ON rp.role_id = r.id WHERE rp.module = ? AND rp.action = ?
       )
     )`,
    [module, action],
    conn,
  );
  for (const u of users) await notifyUser(u.id, input, conn);
}

/** Gui thong bao cho toan bo nguoi dung dang hoat dong */
export async function notifyAllUsers(input: NotifyInput, conn: Queryable = getPool()): Promise<void> {
  const users = await query<{ id: number }>('SELECT id FROM users WHERE is_active = 1', [], conn);
  for (const u of users) await notifyUser(u.id, input, conn);
}

/** Gui thong bao cho quan ly truc tiep cua nhan vien */
export async function notifyManagerOf(employeeId: number, input: NotifyInput, conn: Queryable = getPool()): Promise<void> {
  const rows = await query<{ manager_id: number | null }>('SELECT manager_id FROM employees WHERE id = ?', [employeeId], conn);
  const managerId = rows[0]?.manager_id;
  if (managerId) await notifyEmployee(managerId, input, conn);
}
