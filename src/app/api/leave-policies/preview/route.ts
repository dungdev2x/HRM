import { ok, parseBody, withAuth } from '@/lib/api';
import { previewPolicyImpact } from '@/services/leave-policy.service';
import { policyPreviewSchema } from '@/validations/leave-policy';

/** POST /api/leave-policies/preview { policy, year } - xem truoc tac dong (khong ghi du lieu) */
export const POST = withAuth(
  async ({ req }) => {
    const { policy, year } = await parseBody(req, policyPreviewSchema);
    return ok(await previewPolicyImpact(policy, policy.leave_type_id, year));
  },
  { module: 'leave', action: 'manage' },
);
