import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createAdjustment, listAdjustments } from '@/services/payroll-adjustment.service';
import { payrollAdjustmentSchema } from '@/validations/payroll';

type Params = { id: string };

/** GET /api/payroll-periods/:id/adjustments?employee_id= */
export const GET = withAuth<Params>(
  async ({ req, params }) => {
    const employeeId = Number(req.nextUrl.searchParams.get('employee_id')) || undefined;
    return ok(await listAdjustments(parseId(params.id), employeeId));
  },
  { module: 'payroll', action: 'manage' },
);

/** POST /api/payroll-periods/:id/adjustments */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const periodId = parseId(params.id);
    const input = await parseBody(req, payrollAdjustmentSchema);
    const result = await createAdjustment(periodId, input, user);
    await writeAudit({ user, action: 'create', entity: 'payroll_adjustment', entityId: result.id, changes: { ...input, payroll_period_id: periodId }, req });
    return created(result, result.recalculated ? 'Đã thêm điều chỉnh và tính lại lương' : 'Đã thêm điều chỉnh');
  },
  { module: 'payroll', action: 'manage' },
);
