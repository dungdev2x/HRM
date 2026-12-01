import { ok, parseId, withAuth } from '@/lib/api';
import { can } from '@/lib/permissions';
import { getPayslip } from '@/services/payroll.service';

type Params = { id: string };

/** GET /api/payslips/:id -> chi tiet phieu luong (nhan vien chi xem phieu cua minh) */
export const GET = withAuth<Params>(
  async ({ params, user }) => ok(await getPayslip(parseId(params.id), user, can(user.role, 'payroll', 'manage'))),
  { module: 'payroll' },
);
