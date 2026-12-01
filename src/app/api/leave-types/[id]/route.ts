import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteLeaveType, getLeaveType, updateLeaveType } from '@/services/leave-type.service';
import { leaveTypeSchema } from '@/validations/leave';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getLeaveType(parseId(params.id))), { module: 'leave' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, leaveTypeSchema);
    await updateLeaveType(id, input);
    await writeAudit({ user, action: 'update', entity: 'leave_type', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'leave', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteLeaveType(id);
    await writeAudit({ user, action: 'delete', entity: 'leave_type', entityId: id, req });
    return ok(null, 'Đã xóa loại nghỉ phép');
  },
  { module: 'leave', action: 'manage' },
);
