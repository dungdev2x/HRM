import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { submitSelfAssessment } from '@/services/performance.service';
import { selfAssessmentSchema } from '@/validations/performance';

/** POST /api/performance-reviews/:id/self - nhan vien tu danh gia */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, selfAssessmentSchema);
    await submitSelfAssessment(id, user, input);
    await writeAudit({ user, action: 'self_assess', entity: 'performance_review', entityId: id, changes: input, req });
    return ok({ id }, 'Đã gửi tự đánh giá');
  },
  { module: 'performance' },
);
