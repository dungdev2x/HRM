import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteEmployeeAllowance, getEmployeeAllowance, updateEmployeeAllowance } from '@/services/allowance.service';
import { employeeAllowanceSchema } from '@/validations/payroll';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getEmployeeAllowance(parseId(params.id))), {
  module: 'allowances',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, employeeAllowanceSchema);
    await updateEmployeeAllowance(id, input);
    await writeAudit({ user, action: 'update', entity: 'employee_allowance', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'allowances', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteEmployeeAllowance(id);
    await writeAudit({ user, action: 'delete', entity: 'employee_allowance', entityId: id, req });
    return ok(null, 'Đã xóa phụ cấp');
  },
  { module: 'allowances', action: 'manage' },
);
