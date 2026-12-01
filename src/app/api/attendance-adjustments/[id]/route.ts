import { ok, parseId, withAuth } from '@/lib/api';
import { ForbiddenError } from '@/lib/errors';
import { getAccessScope, inScope } from '@/lib/scope';
import { getAdjustment } from '@/services/attendance-adjustment.service';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const adj = await getAdjustment(parseId(params.id));
    if (!inScope(await getAccessScope(user, 'attendance'), adj.employee_id)) throw new ForbiddenError();
    return ok(adj);
  },
  { module: 'attendance' },
);
