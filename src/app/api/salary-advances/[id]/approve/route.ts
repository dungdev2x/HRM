import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvalDecisionSchema } from '@/lib/validation';
import { approvalResultMessage } from '@/services/approval.helpers';
import { decideSalaryAdvance } from '@/services/salary-advance.service';

type Params = { id: string };

/** POST /api/salary-advances/:id/approve { decision, reject_reason? } (ke toan / admin) */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, approvalDecisionSchema);
    const result = await decideSalaryAdvance(id, input, user);
    await writeAudit({ user, action: input.decision === 'approved' ? 'approve' : 'reject', entity: 'salary_advance', entityId: id, changes: input, req });
    return ok({ id, ...result }, approvalResultMessage(result, 'tạm ứng'));
  },
  { module: 'finance' },
);
