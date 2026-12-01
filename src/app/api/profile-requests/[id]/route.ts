import { ok, parseId, withAuth } from '@/lib/api';
import { getProfileRequest } from '@/services/profile-request.service';

export const GET = withAuth<{ id: string }>(async ({ params, user }) => ok(await getProfileRequest(parseId(params.id), user)), {
  module: 'profile_requests',
});
