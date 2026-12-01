import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createReviewCycle, listReviewCycles } from '@/services/performance.service';
import { reviewCycleSchema } from '@/validations/performance';

/** GET /api/review-cycles?status=&search= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await listReviewCycles({ status: sp.get('status') ?? undefined, search: sp.get('search') ?? undefined }));
  },
  { module: 'performance' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, reviewCycleSchema);
    const id = await createReviewCycle(input);
    await writeAudit({ user, action: 'create', entity: 'review_cycle', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'performance', action: 'manage' },
);
