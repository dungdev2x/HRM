import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideResignation } from '@/services/resignation.service';
import { resignationApprovalSchema } from '@/validations/resignation';

type Params = { id: string };

/** POST /api/resignations/:id/approve { decision, reject_reason?, approved_last_day? } */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, resignationApprovalSchema);
    const result = await decideResignation(id, input, user);
    await writeAudit({ user, action: input.decision === 'approved' ? 'approve' : 'reject', entity: 'resignation', entityId: id, changes: input, req });
    return ok({ id, ...result }, approvalResultMessage(result, 'đơn nghỉ việc'));
  },
  { module: 'resignations' },
);
