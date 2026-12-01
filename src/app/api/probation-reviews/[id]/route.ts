import { ok, parseId, withAuth } from '@/lib/api';
import { getProbationReview } from '@/services/probation.service';

export const GET = withAuth<{ id: string }>(async ({ params, user }) => ok(await getProbationReview(parseId(params.id), user)), {
  module: 'onboarding',
});
