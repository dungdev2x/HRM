import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deletePeriod, getPeriod, listPayslips, updatePeriod } from '@/services/payroll.service';
import { payrollPeriodUpdateSchema } from '@/validations/payroll';

type Params = { id: string };

/** GET /api/payroll-periods/:id -> ky luong + danh sach phieu luong */
export const GET = withAuth<Params>(
  async ({ params }) => {
    const id = parseId(params.id);
    const [period, payslips] = await Promise.all([getPeriod(id), listPayslips(id)]);
    return ok({ period, payslips });
  },
  { module: 'payroll', action: 'manage' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, payrollPeriodUpdateSchema);
    await updatePeriod(id, input);
    await writeAudit({ user, action: 'update', entity: 'payroll_period', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deletePeriod(id);
    await writeAudit({ user, action: 'delete', entity: 'payroll_period', entityId: id, req });
    return ok(null, 'Đã xóa kỳ lương');
  },
  { module: 'payroll', action: 'manage' },
);
