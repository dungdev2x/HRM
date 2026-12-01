import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { notifyEmployee } from '@/lib/notify';
import { getAccessScope } from '@/lib/scope';
import { createReward, listRewards } from '@/services/reward.service';
import { REWARD_TYPES, type RewardType } from '@/types/payroll';
import { rewardDisciplineSchema } from '@/validations/payroll';

function parseRewardType(value: string | null): RewardType | undefined {
  return value && (REWARD_TYPES as readonly string[]).includes(value) ? (value as RewardType) : undefined;
}

/** GET /api/rewards?search=&record_type=&from=&to=&page= */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'rewards');
    return ok(
      await listRewards(
        {
          search: q.search,
          record_type: parseRewardType(sp.get('record_type')),
          from: sp.get('from') ?? undefined,
          to: sp.get('to') ?? undefined,
          page: q.page,
          pageSize: q.pageSize,
        },
        scope,
      ),
    );
  },
  { module: 'rewards' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, rewardDisciplineSchema);
    const id = await createReward(input, user.id);
    await writeAudit({ user, action: 'create', entity: 'reward_discipline', entityId: id, changes: input, req });
    await notifyEmployee(input.employee_id, {
      title: input.record_type === 'reward' ? `Bạn được khen thưởng: ${input.title}` : `Quyết định kỷ luật: ${input.title}`,
      link: '/rewards',
      type: input.record_type === 'reward' ? 'success' : 'warning',
    });
    return created({ id });
  },
  { module: 'rewards', action: 'manage' },
);
