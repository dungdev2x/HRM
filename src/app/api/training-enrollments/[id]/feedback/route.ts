import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { submitEnrollmentFeedback } from '@/services/training.service';
import { enrollmentFeedbackSchema } from '@/validations/training';

/** POST /api/training-enrollments/:id/feedback - hoc vien danh gia khoa hoc */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, enrollmentFeedbackSchema);
    await submitEnrollmentFeedback(id, user, input);
    await writeAudit({ user, action: 'feedback', entity: 'training_enrollment', entityId: id, changes: input, req });
    return ok({ id }, 'Cảm ơn bạn đã gửi đánh giá');
  },
  { module: 'training' },
);
