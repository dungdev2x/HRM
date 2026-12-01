import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { generateReviews } from '@/services/performance.service';

/** POST /api/review-cycles/:id/generate - tao phieu danh gia cho moi nhan vien dang lam viec */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const count = await generateReviews(id);
    await writeAudit({ user, action: 'generate_reviews', entity: 'review_cycle', entityId: id, changes: { count }, req });
    return ok({ count }, count > 0 ? `Đã tạo ${count} phiếu đánh giá` : 'Tất cả nhân viên đã có phiếu đánh giá');
  },
  { module: 'performance', action: 'manage' },
);
