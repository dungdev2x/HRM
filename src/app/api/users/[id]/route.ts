import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteUser, getUser, updateUser } from '@/services/user.service';
import { updateUserSchema } from '@/validations/user';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getUser(parseId(params.id))), { module: 'users' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, updateUserSchema);
    await updateUser(id, input, user);
    await writeAudit({
      user,
      action: 'update',
      entity: 'user',
      entityId: id,
      changes: { ...input, password: input.password ? '(đã đổi)' : undefined },
      req,
    });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'users', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteUser(id, user.id);
    await writeAudit({ user, action: 'delete', entity: 'user', entityId: id, req });
    return ok(null, 'Đã xóa người dùng');
  },
  { module: 'users', action: 'manage' },
);
