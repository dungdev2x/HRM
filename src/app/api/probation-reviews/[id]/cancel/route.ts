import { ok, parseId, withAuth } from '@/lib/api';
import { cancelProbationReview } from '@/services/probation.service';

export const POST = withAuth<{ id: string }>(
  async ({ params, user }) => {
    await cancelProbationReview(parseId(params.id), user);
    return ok(null, 'Đã hủy phiếu đánh giá');
  },
  { module: 'onboarding', action: 'manage' },
);
