import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { completeBusinessTrip } from '@/services/business-trip.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await completeBusinessTrip(id, user);
    await writeAudit({ user, action: 'complete', entity: 'business_trip', entityId: id, req });
    return ok({ id }, 'Đã đánh dấu hoàn thành chuyến công tác');
  },
  { module: 'business_trips' },
);
