import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalDecisionSchema } from '@/lib/validation';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideExpenseClaim } from '@/services/expense-claim.service';

type Params = { id: string };

/** POST /api/expense-claims/:id/approve  { decision: 'approved' | 'rejected', reject_reason? } */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, approvalDecisionSchema);
    const result = await decideExpenseClaim(id, input, user);
    await writeAudit({ user, action: input.decision === 'approved' ? 'approve' : 'reject', entity: 'expense_claim', entityId: id, changes: input, req });
    return ok({ id, ...result }, approvalResultMessage(result, 'đề nghị'));
  },
  { module: 'finance' },
);
