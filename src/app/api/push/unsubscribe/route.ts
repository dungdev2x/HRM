import { z } from 'zod';
import { ok, parseBody, withAuth } from '@/lib/api';
import { removeSubscription } from '@/services/push.service';

const unsubscribeSchema = z.object({ endpoint: z.string().min(1).max(700) });

/** POST /api/push/unsubscribe { endpoint } */
export const POST = withAuth(async ({ req, user }) => {
  const input = await parseBody(req, unsubscribeSchema);
  await removeSubscription(user.id, input.endpoint);
  return ok(null, 'Đã tắt thông báo đẩy trên thiết bị này');
});
