import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { can } from '@/lib/permissions';
import { createRewardItem, listRewardItems } from '@/services/points.service';
import { rewardItemSchema } from '@/validations/social';

export const GET = withAuth(async ({ user }) => ok(await listRewardItems(!can(user.role, 'points', 'manage'))), { module: 'points' });

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, rewardItemSchema);
    const id = await createRewardItem(input);
    await writeAudit({ user, action: 'create', entity: 'reward_item', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'points', action: 'manage' },
);
