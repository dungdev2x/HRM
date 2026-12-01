import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { createBusinessTrip, listBusinessTrips } from '@/services/business-trip.service';
import { businessTripSchema } from '@/validations/business-trip';

export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'business_trips');
    return ok(
      await listBusinessTrips(scope, {
        status: sp.get('status') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
        search: q.search,
        page: q.page,
        pageSize: q.pageSize,
      }),
    );
  },
  { module: 'business_trips' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, businessTripSchema);
    const id = await createBusinessTrip(user, input);
    await writeAudit({ user, action: 'create', entity: 'business_trip', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đơn công tác');
  },
  { module: 'business_trips' },
);
