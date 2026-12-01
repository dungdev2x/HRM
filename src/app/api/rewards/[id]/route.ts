import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { deleteReward, getReward, updateReward } from '@/services/reward.service';
import { rewardDisciplineSchema } from '@/validations/payroll';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => ok(await getReward(parseId(params.id), await getAccessScope(user, 'rewards'))),
  { module: 'rewards' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, rewardDisciplineSchema);
    await updateReward(id, input);
    await writeAudit({ user, action: 'update', entity: 'reward_discipline', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'rewards', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteReward(id);
    await writeAudit({ user, action: 'delete', entity: 'reward_discipline', entityId: id, req });
    return ok(null, 'Đã xóa');
  },
  { module: 'rewards', action: 'manage' },
);
