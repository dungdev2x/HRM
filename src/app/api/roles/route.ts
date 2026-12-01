import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createRole, listRoles } from '@/services/role.service';
import { createRoleSchema } from '@/validations/role';

export const GET = withAuth(async () => ok(await listRoles()), { module: 'roles' });

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, createRoleSchema);
    const id = await createRole(input);
    await writeAudit({ user, action: 'create', entity: 'role', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'roles', action: 'manage' },
);
