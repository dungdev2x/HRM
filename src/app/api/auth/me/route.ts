import { ok, withAuth } from '@/lib/api';

export const GET = withAuth(async ({ user }) => ok(user));
