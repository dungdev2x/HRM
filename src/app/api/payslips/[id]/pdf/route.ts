import { parseId, withAuth } from '@/lib/api';
import { pdfResponse } from '@/lib/export/pdf';
import { can } from '@/lib/permissions';
import { getPayslip } from '@/services/payroll.service';
import { buildPayslipPdf } from '@/services/payslip-document.service';

type Params = { id: string };

/** GET /api/payslips/:id/pdf?inline=1 -> file PDF phieu luong (nhan vien chi tai duoc phieu cua minh, da phat hanh) */
export const GET = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await getPayslip(id, user, can(user.role, 'payroll', 'manage')); // kiem tra quyen xem
    const { buffer, filename } = await buildPayslipPdf(id);
    return pdfResponse(buffer, filename, req.nextUrl.searchParams.get('inline') === '1');
  },
  { module: 'payroll' },
);
