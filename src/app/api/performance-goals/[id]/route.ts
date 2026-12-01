import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { inScope, getAccessScope } from '@/lib/scope';
import { deleteGoal, getGoal, updateGoal } from '@/services/performance.service';
import { performanceGoalSchema } from '@/validations/performance';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const goal = await getGoal(parseId(params.id));
    const scope = await getAccessScope(user, 'performance');
    if (!inScope(scope, goal.employee_id)) throw new ForbiddenError();
    return ok(goal);
  },
  { module: 'performance' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, performanceGoalSchema);
    await updateGoal(id, user, input);
    await writeAudit({ user, action: 'update', entity: 'performance_goal', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'performance' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteGoal(id, user);
    await writeAudit({ user, action: 'delete', entity: 'performance_goal', entityId: id, req });
    return ok(null, 'Đã xóa mục tiêu');
  },
  { module: 'performance' },
);
