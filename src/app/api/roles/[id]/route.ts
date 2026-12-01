import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteRole, getRole, updateRole } from '@/services/role.service';
import { updateRoleSchema } from '@/validations/role';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getRole(parseId(params.id))), { module: 'roles' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, updateRoleSchema);
    await updateRole(id, input);
    await writeAudit({ user, action: 'update', entity: 'role', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'roles', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteRole(id);
    await writeAudit({ user, action: 'delete', entity: 'role', entityId: id, req });
    return ok(null, 'Đã xóa vai trò');
  },
  { module: 'roles', action: 'manage' },
);
