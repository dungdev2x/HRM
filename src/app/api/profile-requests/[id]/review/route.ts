import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { reviewProfileRequest } from '@/services/profile-request.service';
import { profileReviewSchema } from '@/validations/profile-request';

/** POST /api/profile-requests/:id/review  { decision, fields?, review_note } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, profileReviewSchema);
    const result = await reviewProfileRequest(id, user, input);
    await writeAudit({
      user,
      action: input.decision === 'approved' ? 'approve' : 'reject',
      entity: 'profile_change_request',
      entityId: id,
      changes: { applied: result.applied, note: input.review_note },
      req,
    });
    return ok(result, input.decision === 'approved' ? 'Đã duyệt và cập nhật hồ sơ' : 'Đã từ chối đề nghị');
  },
  { module: 'profile_requests', action: 'manage' },
);
