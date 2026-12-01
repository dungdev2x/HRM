import { ok, parseListQuery, withAuth } from '@/lib/api';
import { listNotifications } from '@/services/notification.service';

export const GET = withAuth(async ({ req, user }) => {
  const q = parseListQuery(req);
  return ok(await listNotifications(user.id, q.page, q.pageSize, req.nextUrl.searchParams.get('unread') === '1'));
});
