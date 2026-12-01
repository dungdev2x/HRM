import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { finalizeReview } from '@/services/performance.service';

/** POST /api/performance-reviews/:id/finalize - HR chot diem tong ket & xep loai */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const result = await finalizeReview(id, user);
    await writeAudit({ user, action: 'finalize', entity: 'performance_review', entityId: id, changes: { ...result }, req });
    return ok(result, `Đã chốt kết quả: ${result.final_score} điểm - xếp loại ${result.rating}`);
  },
  { module: 'performance', action: 'manage' },
);
