import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { submitManagerReview } from '@/services/performance.service';
import { managerReviewSchema } from '@/validations/performance';

/** POST /api/performance-reviews/:id/manager - quan ly / HR cham diem */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, managerReviewSchema);
    await submitManagerReview(id, user, input);
    await writeAudit({ user, action: 'manager_review', entity: 'performance_review', entityId: id, changes: input, req });
    return ok({ id }, 'Đã lưu đánh giá của quản lý');
  },
  { module: 'performance' },
);
