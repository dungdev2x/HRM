import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteExpenseClaim, getExpenseClaim } from '@/services/expense-claim.service';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getExpenseClaim(parseId(params.id), user)), {
  module: 'finance',
});

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteExpenseClaim(id, user);
    await writeAudit({ user, action: 'delete', entity: 'expense_claim', entityId: id, req });
    return ok(null, 'Đã xóa đề nghị thanh toán');
  },
  { module: 'finance' },
);
