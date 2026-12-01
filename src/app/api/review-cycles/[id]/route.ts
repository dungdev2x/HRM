import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteReviewCycle, getReviewCycle, updateReviewCycle } from '@/services/performance.service';
import { reviewCycleSchema } from '@/validations/performance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getReviewCycle(parseId(params.id))), {
  module: 'performance',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, reviewCycleSchema);
    await updateReviewCycle(id, input);
    await writeAudit({ user, action: 'update', entity: 'review_cycle', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'performance', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteReviewCycle(id);
    await writeAudit({ user, action: 'delete', entity: 'review_cycle', entityId: id, req });
    return ok(null, 'Đã xóa kỳ đánh giá');
  },
  { module: 'performance', action: 'manage' },
);
