import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelBusinessTrip } from '@/services/business-trip.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelBusinessTrip(id, user);
    await writeAudit({ user, action: 'cancel', entity: 'business_trip', entityId: id, req });
    return ok({ id }, 'Đã hủy đơn công tác');
  },
  { module: 'business_trips' },
);
