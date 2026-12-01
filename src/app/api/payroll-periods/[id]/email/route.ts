import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { sendPeriodPayslips } from '@/services/payslip-document.service';

type Params = { id: string };

/** POST /api/payroll-periods/:id/email -> gui phieu luong PDF cho toan bo nhan vien co email */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const result = await sendPeriodPayslips(id);
    await writeAudit({ user, action: 'email_payslips', entity: 'payroll_period', entityId: id, changes: { ...result }, req });
    const missing = result.no_email.length ? ` ${result.no_email.length} nhân viên chưa có email: ${result.no_email.slice(0, 5).join(', ')}${result.no_email.length > 5 ? '...' : ''}` : '';
    return ok(result, `Đã gửi ${result.queued} phiếu lương.${missing}`);
  },
  { module: 'payroll', action: 'manage' },
);
