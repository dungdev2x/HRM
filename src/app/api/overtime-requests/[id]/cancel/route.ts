import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelOvertimeRequest } from '@/services/overtime.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelOvertimeRequest(id, user);
    await writeAudit({ user, action: 'cancel', entity: 'overtime_request', entityId: id, req });
    return ok({ id }, 'Đã hủy đơn làm thêm giờ');
  },
  { module: 'overtime' },
);
