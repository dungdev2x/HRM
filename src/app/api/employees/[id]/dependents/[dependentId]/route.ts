import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteDependent, updateDependent } from '@/services/employee-profile.service';
import { dependentSchema } from '@/validations/employee';

type Params = { id: string; dependentId: string };

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const employeeId = parseId(params.id);
    const id = parseId(params.dependentId);
    const input = await parseBody(req, dependentSchema);
    await updateDependent(employeeId, id, input);
    await writeAudit({ user, action: 'update', entity: 'employee_dependent', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật');
  },
  { module: 'employees', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.dependentId);
    await deleteDependent(parseId(params.id), id);
    await writeAudit({ user, action: 'delete', entity: 'employee_dependent', entityId: id, req });
    return ok(null, 'Đã xóa người phụ thuộc');
  },
  { module: 'employees', action: 'manage' },
);
