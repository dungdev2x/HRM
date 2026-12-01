import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { resendPayslip } from '@/services/payslip-document.service';

type Params = { id: string };

/** POST /api/payslips/:id/email -> gui (lai) phieu luong qua email */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await resendPayslip(id);
    await writeAudit({ user, action: 'email_payslip', entity: 'payslip', entityId: id, req });
    return ok({ id }, 'Đã gửi phiếu lương qua email');
  },
  { module: 'payroll', action: 'manage' },
);
