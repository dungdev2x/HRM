import 'server-only';
import { execute, paginate } from '@/lib/db';
import type { Notification, Paginated } from '@/types';

export async function listNotifications(
  userId: number,
  page: number,
  pageSize: number,
  unreadOnly = false,
): Promise<Paginated<Notification>> {
  const where = `WHERE user_id = ? ${unreadOnly ? 'AND is_read = 0' : ''}`;
  return paginate<Notification>(
    `SELECT * FROM notifications ${where} ORDER BY created_at DESC, id DESC`,
    `SELECT COUNT(*) FROM notifications ${where}`,
    [userId],
    page,
    pageSize,
  );
}

export async function markNotificationRead(id: number, userId: number): Promise<void> {
  await execute('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ? AND user_id = ?', [id, userId]);
}

export async function markAllNotificationsRead(userId: number): Promise<void> {
  await execute('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ? AND is_read = 0', [userId]);
}
