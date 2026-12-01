import { created, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { redeem } from '@/services/points.service';
import { redeemSchema } from '@/validations/social';

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, redeemSchema);
    const id = await redeem(user, input);
    await writeAudit({ user, action: 'redeem', entity: 'reward_redemption', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi yêu cầu đổi quà');
  },
  { module: 'points' },
);
