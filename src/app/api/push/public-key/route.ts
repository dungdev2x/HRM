import { ok, withAuth } from '@/lib/api';
import { countSubscriptions, isPushConfigured, vapidPublicKey } from '@/services/push.service';

export interface PushPublicKeyResponse {
  enabled: boolean;
  publicKey: string | null;
  subscriptions: number;
}

/** GET /api/push/public-key -> khoa VAPID cong khai (hoac enabled = false neu chua cau hinh) */
export const GET = withAuth(async ({ user }) =>
  ok<PushPublicKeyResponse>({
    enabled: isPushConfigured(),
    publicKey: vapidPublicKey(),
    subscriptions: await countSubscriptions(user.id),
  }),
);
