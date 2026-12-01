import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { submitManagerReview } from '@/services/probation.service';
import { managerProbationSchema, type ManagerProbationInput } from '@/validations/onboarding';

/** POST: quan ly gui danh gia thu viec */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = (await parseBody(req, managerProbationSchema)) as ManagerProbationInput;
    await submitManagerReview(id, input, user);
    await writeAudit({ user, action: 'submit', entity: 'probation_review', entityId: id, req });
    return ok({ id }, 'Đã gửi đánh giá thử việc cho Nhân sự');
  },
  { module: 'onboarding' },
);
