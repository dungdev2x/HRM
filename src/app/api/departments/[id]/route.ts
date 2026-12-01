import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteDepartment, getDepartment, updateDepartment } from '@/services/department.service';
import { departmentSchema } from '@/validations/organization';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getDepartment(parseId(params.id))), {
  module: 'departments',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, departmentSchema);
    await updateDepartment(id, input);
    await writeAudit({ user, action: 'update', entity: 'department', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'departments', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteDepartment(id);
    await writeAudit({ user, action: 'delete', entity: 'department', entityId: id, req });
    return ok(null, 'Đã xóa phòng ban');
  },
  { module: 'departments', action: 'manage' },
);
