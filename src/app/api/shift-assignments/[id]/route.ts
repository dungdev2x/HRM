import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteShiftAssignment, getShiftAssignment, updateShiftAssignment } from '@/services/shift.service';
import { shiftAssignmentSchema } from '@/validations/attendance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getShiftAssignment(parseId(params.id))), { module: 'shifts' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, shiftAssignmentSchema);
    await updateShiftAssignment(id, input);
    await writeAudit({ user, action: 'update', entity: 'shift_assignment', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'shifts', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteShiftAssignment(id);
    await writeAudit({ user, action: 'delete', entity: 'shift_assignment', entityId: id, req });
    return ok(null, 'Đã xóa phân ca');
  },
  { module: 'shifts', action: 'manage' },
);
