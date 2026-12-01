import { ok, parseId, withAuth } from '@/lib/api';
import { ForbiddenError } from '@/lib/errors';
import { canSeeResults, getCampaign, getResults } from '@/services/eom.service';

export const GET = withAuth<{ id: string }>(
  async ({ params, user }) => {
    const campaign = await getCampaign(parseId(params.id));
    if (!(await canSeeResults(user, campaign))) throw new ForbiddenError('Kết quả sẽ được công bố khi đợt bình chọn kết thúc');
    return ok(await getResults(campaign.id));
  },
  { module: 'social' },
);
