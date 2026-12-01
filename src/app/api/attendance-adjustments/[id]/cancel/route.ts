import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelAdjustment } from '@/services/attendance-adjustment.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelAdjustment(id, user);
    await writeAudit({ user, action: 'cancel', entity: 'attendance_adjustment', entityId: id, req });
    return ok({ id }, 'Đã hủy đơn giải trình');
  },
  { module: 'attendance' },
);
