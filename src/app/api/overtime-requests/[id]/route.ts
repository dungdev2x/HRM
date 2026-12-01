import { ok, parseId, withAuth } from '@/lib/api';
import { ForbiddenError } from '@/lib/errors';
import { getAccessScope, inScope } from '@/lib/scope';
import { getOvertimeRequest } from '@/services/overtime.service';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const req = await getOvertimeRequest(parseId(params.id));
    if (!inScope(await getAccessScope(user, 'overtime'), req.employee_id)) throw new ForbiddenError();
    return ok(req);
  },
  { module: 'overtime' },
);
