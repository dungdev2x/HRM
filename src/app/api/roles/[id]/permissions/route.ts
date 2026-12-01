import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getRole, resetRolePermissions, setRolePermissions } from '@/services/role.service';
import { rolePermissionsSchema } from '@/validations/role';

type Params = { id: string };

/** PUT /api/roles/:id/permissions  body: { permissions: ['employees:view', ...] } */
export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const before = await getRole(id);
    const input = await parseBody(req, rolePermissionsSchema);
    await setRolePermissions(id, input);
    const added = input.permissions.filter((p) => !before.permissions.includes(p));
    const removed = before.permissions.filter((p) => !input.permissions.includes(p));
    await writeAudit({
      user,
      action: 'update_permissions',
      entity: 'role',
      entityId: id,
      description: `Cập nhật quyền vai trò ${before.code}`,
      changes: { added, removed },
      req,
    });
    return ok({ id, permissions: input.permissions }, 'Đã lưu phân quyền');
  },
  { module: 'roles', action: 'manage' },
);

/** DELETE /api/roles/:id/permissions -> khoi phuc quyen mac dinh (vai tro he thong) */
export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await resetRolePermissions(id);
    await writeAudit({ user, action: 'reset_permissions', entity: 'role', entityId: id, req });
    const { permissions } = await getRole(id);
    return ok({ id, permissions }, 'Đã khôi phục quyền mặc định');
  },
  { module: 'roles', action: 'manage' },
);
