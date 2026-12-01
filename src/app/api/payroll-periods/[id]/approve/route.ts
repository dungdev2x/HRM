import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { approvePeriod } from '@/services/payroll.service';

type Params = { id: string };

/** POST /api/payroll-periods/:id/approve */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await approvePeriod(id, user);
    await writeAudit({ user, action: 'approve', entity: 'payroll_period', entityId: id, req });
    return ok({ id }, 'Đã duyệt bảng lương');
  },
  { module: 'payroll', action: 'approve' },
);
