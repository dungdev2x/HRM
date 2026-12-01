import { ok, parseId, withAuth } from '@/lib/api';
import { ForbiddenError } from '@/lib/errors';
import { getAccessScope, inScope } from '@/lib/scope';
import { getLeaveRequest } from '@/services/leave-request.service';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const req = await getLeaveRequest(parseId(params.id));
    if (!inScope(await getAccessScope(user, 'leave'), req.employee_id)) throw new ForbiddenError();
    return ok(req);
  },
  { module: 'leave' },
);
