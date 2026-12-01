import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteAdjustment, updateAdjustment } from '@/services/payroll-adjustment.service';
import { payrollAdjustmentSchema } from '@/validations/payroll';

type Params = { id: string };

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, payrollAdjustmentSchema);
    const result = await updateAdjustment(id, input);
    await writeAudit({ user, action: 'update', entity: 'payroll_adjustment', entityId: id, changes: input, req });
    return ok(result, result.recalculated ? 'Đã cập nhật và tính lại lương' : 'Đã cập nhật');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const result = await deleteAdjustment(id);
    await writeAudit({ user, action: 'delete', entity: 'payroll_adjustment', entityId: id, req });
    return ok(result, result.recalculated ? 'Đã xóa và tính lại lương' : 'Đã xóa điều chỉnh');
  },
  { module: 'payroll', action: 'manage' },
);
