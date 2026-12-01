import { ok, parseId, withAuth } from '@/lib/api';
import { canUserDecide } from '@/services/approval-engine.service';
import { getBusinessTripForUser } from '@/services/business-trip.service';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const id = parseId(params.id);
    return ok(await getBusinessTripForUser(id, user, await canUserDecide(user, 'business_trip', id)));
  },
  { module: 'business_trips' },
);
