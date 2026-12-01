import { ok, parseId, withAuth } from '@/lib/api';
import { markNotificationRead } from '@/services/notification.service';

export const POST = withAuth<{ id: string }>(async ({ params, user }) => {
  await markNotificationRead(parseId(params.id), user.id);
  return ok(null);
});
