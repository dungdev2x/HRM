import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalDecisionSchema } from '@/lib/validation';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideOvertimeRequest } from '@/services/overtime.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const decision = await parseBody(req, approvalDecisionSchema);
    const result = await decideOvertimeRequest(id, user, decision);
    await writeAudit({ user, action: decision.decision === 'approved' ? 'approve' : 'reject', entity: 'overtime_request', entityId: id, changes: decision, req });
    return ok({ id, ...result }, approvalResultMessage(result, 'đơn làm thêm giờ'));
  },
  { module: 'overtime' },
);
