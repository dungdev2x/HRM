import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deletePosition, getPosition, updatePosition } from '@/services/position.service';
import { positionSchema } from '@/validations/organization';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getPosition(parseId(params.id))), { module: 'positions' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, positionSchema);
    await updatePosition(id, input);
    await writeAudit({ user, action: 'update', entity: 'position', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'positions', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deletePosition(id);
    await writeAudit({ user, action: 'delete', entity: 'position', entityId: id, req });
    return ok(null, 'Đã xóa chức vụ');
  },
  { module: 'positions', action: 'manage' },
);
