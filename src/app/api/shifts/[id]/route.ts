import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteShift, getShift, updateShift } from '@/services/shift.service';
import { workShiftSchema } from '@/validations/attendance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getShift(parseId(params.id))), { module: 'shifts' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, workShiftSchema);
    await updateShift(id, input);
    await writeAudit({ user, action: 'update', entity: 'work_shift', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'shifts', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteShift(id);
    await writeAudit({ user, action: 'delete', entity: 'work_shift', entityId: id, req });
    return ok(null, 'Đã xóa ca làm việc');
  },
  { module: 'shifts', action: 'manage' },
);
