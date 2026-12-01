import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createExpenseClaim, listExpenseClaims } from '@/services/expense-claim.service';
import { expenseClaimSchema } from '@/validations/finance';

/** GET /api/expense-claims?status=&category_id=&from=&to=&search=&page= */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listExpenseClaims(
        user,
        {
          status: sp.get('status') ?? undefined,
          category_id: sp.get('category_id') ?? undefined,
          from: sp.get('from') ?? undefined,
          to: sp.get('to') ?? undefined,
          search: q.search,
        },
        q.page,
        q.pageSize,
      ),
    );
  },
  { module: 'finance' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, expenseClaimSchema);
    const id = await createExpenseClaim(input, user);
    await writeAudit({ user, action: 'create', entity: 'expense_claim', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đề nghị thanh toán');
  },
  { module: 'finance' },
);
