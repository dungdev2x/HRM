import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createDependent, listDependents } from '@/services/employee-profile.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { dependentSchema } from '@/validations/employee';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const id = parseId(params.id);
    await getEmployeeForUser(id, user);
    return ok(await listDependents(id));
  },
  { module: 'employees' },
);

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const employeeId = parseId(params.id);
    const input = await parseBody(req, dependentSchema);
    const id = await createDependent(employeeId, input);
    await writeAudit({ user, action: 'create', entity: 'employee_dependent', entityId: id, changes: { employee_id: employeeId, ...input }, req });
    return created({ id }, 'Đã thêm người phụ thuộc');
  },
  { module: 'employees', action: 'manage' },
);
