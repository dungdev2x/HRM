import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { payPeriod } from '@/services/payroll.service';

type Params = { id: string };

/** POST /api/payroll-periods/:id/pay -> danh dau da chi tra, ghi so chi */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await payPeriod(id, user);
    await writeAudit({ user, action: 'pay', entity: 'payroll_period', entityId: id, req });
    return ok({ id }, 'Đã ghi nhận chi trả lương');
  },
  { module: 'payroll', action: 'approve' },
);
