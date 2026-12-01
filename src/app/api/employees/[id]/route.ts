import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteEmployee, getEmployeeForUser, updateEmployee } from '@/services/employee.service';
import { employeeSchema } from '@/validations/employee';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getEmployeeForUser(parseId(params.id), user)), {
  module: 'employees',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, employeeSchema);
    await updateEmployee(id, input, user);
    await writeAudit({ user, action: 'update', entity: 'employee', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật hồ sơ thành công');
  },
  { module: 'employees', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteEmployee(id);
    await writeAudit({ user, action: 'delete', entity: 'employee', entityId: id, req });
    return ok(null, 'Đã xóa nhân viên');
  },
  { module: 'employees', action: 'manage' },
);
