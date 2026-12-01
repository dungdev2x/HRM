import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createEmployee, getEmployeeScope, listEmployees } from '@/services/employee.service';
import { employeeSchema } from '@/validations/employee';
import { parseEmployeeFilter } from './filter';

/** GET /api/employees?search=&department_id=&position_id=&status=&employment_type=&page=&pageSize= */
export const GET = withAuth(
  async ({ req, user }) => {
    const { page, pageSize } = parseListQuery(req);
    const scope = await getEmployeeScope(user);
    return ok(await listEmployees(parseEmployeeFilter(req), page, pageSize, scope));
  },
  { module: 'employees' },
);

/** POST /api/employees */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, employeeSchema);
    const id = await createEmployee(input, user);
    await writeAudit({ user, action: 'create', entity: 'employee', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'employees', action: 'manage' },
);
