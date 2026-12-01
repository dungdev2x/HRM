import { ok, withAuth } from '@/lib/api';
import { listReviews } from '@/services/performance.service';

/** GET /api/performance-reviews?cycle_id=&status=&search= (loc theo pham vi nguoi dung) */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const cycleId = Number(sp.get('cycle_id'));
    return ok(
      await listReviews(user, {
        cycle_id: cycleId > 0 ? cycleId : undefined,
        status: sp.get('status') ?? undefined,
        search: sp.get('search') ?? undefined,
      }),
    );
  },
  { module: 'performance' },
);
