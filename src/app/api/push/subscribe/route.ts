import { z } from 'zod';
import { ok, parseBody, withAuth } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { isPushConfigured, saveSubscription } from '@/services/push.service';

const subscribeSchema = z.object({
  endpoint: z.url('Endpoint không hợp lệ').max(700),
  keys: z.object({ p256dh: z.string().min(10).max(255), auth: z.string().min(4).max(255) }),
});

/** POST /api/push/subscribe { endpoint, keys: { p256dh, auth } } */
export const POST = withAuth(async ({ req, user }) => {
  if (!isPushConfigured()) throw new AppError('Máy chủ chưa cấu hình thông báo đẩy (VAPID)', 422);
  const input = await parseBody(req, subscribeSchema);
  await saveSubscription(user.id, input, req.headers.get('user-agent'));
  return ok(null, 'Đã bật thông báo đẩy trên thiết bị này');
});
