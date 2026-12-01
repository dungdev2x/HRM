import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalDecisionSchema } from '@/lib/validation';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideAdjustment } from '@/services/attendance-adjustment.service';

type Params = { id: string };

/** POST { decision: 'approved' | 'rejected', reject_reason? } */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const decision = await parseBody(req, approvalDecisionSchema);
    const result = await decideAdjustment(id, user, decision);
    await writeAudit({ user, action: decision.decision === 'approved' ? 'approve' : 'reject', entity: 'attendance_adjustment', entityId: id, changes: decision, req });
    return ok({ id, ...result }, approvalResultMessage(result, 'giải trình'));
  },
  { module: 'attendance' },
);
