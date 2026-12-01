import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createManualTransaction, listTransactions, transactionFilterFromParams } from '@/services/finance.service';
import { financeTransactionSchema } from '@/validations/finance';

/** GET /api/finance-transactions?transaction_type=&category_id=&department_id=&from=&to=&page= */
export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    return ok(await listTransactions(transactionFilterFromParams(req.nextUrl.searchParams), q.page, q.pageSize));
  },
  { module: 'finance', action: 'manage' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, financeTransactionSchema);
    const id = await createManualTransaction(input, user.id);
    await writeAudit({ user, action: 'create', entity: 'finance_transaction', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'finance', action: 'manage' },
);
