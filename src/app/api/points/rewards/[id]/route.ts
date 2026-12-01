import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteRewardItem, updateRewardItem } from '@/services/points.service';
import { rewardItemSchema } from '@/validations/social';

type Params = { id: string };

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, rewardItemSchema);
    await updateRewardItem(id, input);
    await writeAudit({ user, action: 'update', entity: 'reward_item', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật quà');
  },
  { module: 'points', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const result = await deleteRewardItem(id);
    await writeAudit({ user, action: 'delete', entity: 'reward_item', entityId: id, req });
    return ok(null, result === 'deleted' ? 'Đã xóa quà' : 'Quà đã có người đổi nên chỉ được ngừng hiển thị');
  },
  { module: 'points', action: 'manage' },
);
