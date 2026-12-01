import { ok, withAuth } from '@/lib/api';
import { markAllNotificationsRead } from '@/services/notification.service';

export const POST = withAuth(async ({ user }) => {
  await markAllNotificationsRead(user.id);
  return ok(null, 'Đã đánh dấu tất cả là đã đọc');
});
