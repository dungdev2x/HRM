import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createGoal, listGoals } from '@/services/performance.service';
import { performanceGoalSchema } from '@/validations/performance';

/** GET /api/performance-goals?cycle_id=&employee_id=&status= (loc theo pham vi) */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const cycleId = Number(sp.get('cycle_id'));
    const employeeId = Number(sp.get('employee_id'));
    return ok(
      await listGoals(user, {
        cycle_id: cycleId > 0 ? cycleId : undefined,
        employee_id: employeeId > 0 ? employeeId : undefined,
        status: sp.get('status') ?? undefined,
      }),
    );
  },
  { module: 'performance' },
);

/** POST - HR hoac quan ly giao muc tieu (kiem tra pham vi trong service) */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, performanceGoalSchema);
    const id = await createGoal(user, input);
    await writeAudit({ user, action: 'create', entity: 'performance_goal', entityId: id, changes: input, req });
    return created({ id }, 'Đã giao mục tiêu');
  },
  { module: 'performance' },
);
