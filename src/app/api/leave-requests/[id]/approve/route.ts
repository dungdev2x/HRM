import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalDecisionSchema } from '@/lib/validation';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideLeaveRequest } from '@/services/leave-request.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const decision = await parseBody(req, approvalDecisionSchema);
    const result = await decideLeaveRequest(id, user, decision);
    await writeAudit({ user, action: decision.decision === 'approved' ? 'approve' : 'reject', entity: 'leave_request', entityId: id, changes: decision, req });
    return ok({ id, ...result }, approvalResultMessage(result, 'đơn nghỉ phép'));
  },
  // Quyen duyet do luong phe duyet quyet dinh (nguoi duyet theo buoc / uy quyen / quan tri)
  { module: 'leave' },
);
