import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { assignReviewer, deleteReview, getReviewForUser } from '@/services/performance.service';
import { reviewerAssignSchema } from '@/validations/performance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getReviewForUser(parseId(params.id), user)), {
  module: 'performance',
});

/** PUT /api/performance-reviews/:id { reviewer_id } - HR phan cong nguoi danh gia */
export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, reviewerAssignSchema);
    await assignReviewer(id, user, input);
    await writeAudit({ user, action: 'assign_reviewer', entity: 'performance_review', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật người đánh giá');
  },
  { module: 'performance', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteReview(id);
    await writeAudit({ user, action: 'delete', entity: 'performance_review', entityId: id, req });
    return ok(null, 'Đã xóa phiếu đánh giá');
  },
  { module: 'performance', action: 'manage' },
);
