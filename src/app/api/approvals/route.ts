import { ok, withAuth } from '@/lib/api';
import { getPendingForUser } from '@/services/approval-engine.service';

/** GET /api/approvals?request_type=&search= : Hop duyet cua nguoi dung hien tai */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await getPendingForUser(user, { request_type: sp.get('request_type') ?? undefined, search: sp.get('search') ?? undefined }));
  },
  { module: 'approvals' },
);
