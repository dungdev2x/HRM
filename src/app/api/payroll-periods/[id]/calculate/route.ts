import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { calculatePeriod } from '@/services/payroll.service';

type Params = { id: string };

/** POST /api/payroll-periods/:id/calculate -> tinh (lai) luong */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const summary = await calculatePeriod(id);
    await writeAudit({ user, action: 'calculate', entity: 'payroll_period', entityId: id, changes: { ...summary }, req });
    return ok(summary, `Đã tính lương cho ${summary.payslip_count} nhân viên`);
  },
  { module: 'payroll', action: 'manage' },
);
