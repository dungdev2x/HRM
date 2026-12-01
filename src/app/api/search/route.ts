import { ok, withAuth } from '@/lib/api';
import { globalSearch } from '@/services/search.service';

/** GET /api/search?q=... -> nhom ket qua tim kiem theo quyen */
export const GET = withAuth(async ({ req, user }) => ok(await globalSearch(user, req.nextUrl.searchParams.get('q') ?? '')));
