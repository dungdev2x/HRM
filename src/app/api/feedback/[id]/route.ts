import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { replyFeedback } from '@/services/feedback.service';
import { feedbackReplySchema } from '@/validations/engagement';

/** PUT /api/feedback/:id { status, hr_reply } - phan hoi gop y */
export const PUT = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await replyFeedback(id, await parseBody(req, feedbackReplySchema));
    await writeAudit({ user, action: 'reply', entity: 'anonymous_feedback', entityId: id, req });
    return ok({ id }, 'Đã cập nhật phản hồi');
  },
  { module: 'engagement', action: 'manage' },
);
