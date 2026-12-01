import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelRedemption, handleRedemption } from '@/services/points.service';
import { redemptionActionSchema } from '@/validations/social';

type Params = { id: string };

/** PUT { status: approved|delivered|rejected, note? } - HR xu ly */
export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, redemptionActionSchema);
    await handleRedemption(id, user, input);
    await writeAudit({ user, action: input.status, entity: 'reward_redemption', entityId: id, changes: input, req });
    return ok(null, 'Đã cập nhật yêu cầu');
  },
  { module: 'points', action: 'manage' },
);

/** DELETE - nhan vien huy yeu cau dang cho cua minh (hoan diem) */
export const DELETE = withAuth<Params>(
  async ({ params, user }) => {
    await cancelRedemption(parseId(params.id), user);
    return ok(null, 'Đã hủy yêu cầu và hoàn điểm');
  },
  { module: 'points' },
);
