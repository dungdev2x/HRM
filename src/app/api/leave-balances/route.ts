import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { listLeaveBalances, upsertLeaveBalance } from '@/services/leave-balance.service';
import { leaveBalanceSchema } from '@/validations/leave';

/** GET /api/leave-balances?year=&leave_type_id=&department_id=&search= */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'leave');
    return ok(
      await listLeaveBalances(scope, {
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        year: Number(sp.get('year')) || new Date().getFullYear(),
        leave_type_id: sp.get('leave_type_id') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
      }),
    );
  },
  { module: 'leave' },
);

/** POST /api/leave-balances - HR tao/ghi de quy phep */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, leaveBalanceSchema);
    const id = await upsertLeaveBalance(input);
    await writeAudit({ user, action: 'create', entity: 'leave_balance', entityId: id, changes: input, req });
    return created({ id }, 'Đã lưu quỹ phép');
  },
  { module: 'leave', action: 'manage' },
);
