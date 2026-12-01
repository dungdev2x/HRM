import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteManualTransaction, getTransaction, updateManualTransaction } from '@/services/finance.service';
import { financeTransactionSchema } from '@/validations/finance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getTransaction(parseId(params.id))), {
  module: 'finance',
  action: 'manage',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, financeTransactionSchema);
    await updateManualTransaction(id, input);
    await writeAudit({ user, action: 'update', entity: 'finance_transaction', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'finance', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteManualTransaction(id);
    await writeAudit({ user, action: 'delete', entity: 'finance_transaction', entityId: id, req });
    return ok(null, 'Đã xóa giao dịch');
  },
  { module: 'finance', action: 'manage' },
);
