import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelLeaveRequest } from '@/services/leave-request.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelLeaveRequest(id, user);
    await writeAudit({ user, action: 'cancel', entity: 'leave_request', entityId: id, req });
    return ok({ id }, 'Đã hủy đơn nghỉ phép');
  },
  { module: 'leave' },
);
