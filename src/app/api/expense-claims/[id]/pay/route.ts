import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { payExpenseClaim } from '@/services/expense-claim.service';
import { payClaimSchema } from '@/validations/finance';

type Params = { id: string };

/** POST /api/expense-claims/:id/pay { payment_method } -> danh dau da thanh toan + ghi so chi */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, payClaimSchema);
    await payExpenseClaim(id, input, user);
    await writeAudit({ user, action: 'pay', entity: 'expense_claim', entityId: id, changes: input, req });
    return ok({ id }, 'Đã ghi nhận thanh toán');
  },
  { module: 'finance', action: 'manage' },
);
