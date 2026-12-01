import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { getAccessScope, inScope } from '@/lib/scope';
import { getLeaveBalance, updateLeaveBalance } from '@/services/leave-balance.service';
import { leaveBalanceUpdateSchema } from '@/validations/leave';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const balance = await getLeaveBalance(parseId(params.id));
    if (!inScope(await getAccessScope(user, 'leave'), balance.employee_id)) throw new ForbiddenError();
    return ok(balance);
  },
  { module: 'leave' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, leaveBalanceUpdateSchema);
    await updateLeaveBalance(id, input);
    await writeAudit({ user, action: 'update', entity: 'leave_balance', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật quỹ phép');
  },
  { module: 'leave', action: 'manage' },
);
