import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createProbationReview, listProbationReviews } from '@/services/probation.service';
import { createProbationReviewSchema } from '@/validations/onboarding';

export const GET = withAuth(
  async ({ req, user }) => ok(await listProbationReviews({ status: req.nextUrl.searchParams.get('status') ?? undefined }, user)),
  { module: 'onboarding' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, createProbationReviewSchema);
    const id = await createProbationReview(input);
    await writeAudit({ user, action: 'create', entity: 'probation_review', entityId: id, changes: input, req });
    return created({ id }, 'Đã tạo phiếu đánh giá thử việc');
  },
  { module: 'onboarding', action: 'manage' },
);
