import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createDepartment, getDepartmentTree, listDepartments } from '@/services/department.service';
import { departmentSchema } from '@/validations/organization';

/** GET /api/departments?search=&is_active=&tree=1 */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    if (sp.get('tree') === '1') return ok(await getDepartmentTree());
    return ok(await listDepartments({ search: sp.get('search') ?? undefined, is_active: sp.get('is_active') ?? undefined }));
  },
  { module: 'departments' },
);

/** POST /api/departments */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, departmentSchema);
    const id = await createDepartment(input);
    await writeAudit({ user, action: 'create', entity: 'department', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'departments', action: 'manage' },
);
