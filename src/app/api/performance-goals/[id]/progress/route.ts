import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { updateGoalProgress } from '@/services/performance.service';
import { goalProgressSchema } from '@/validations/performance';

/** PUT /api/performance-goals/:id/progress - nhan vien cap nhat tien do muc tieu cua minh */
export const PUT = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, goalProgressSchema);
    await updateGoalProgress(id, user, input);
    await writeAudit({ user, action: 'update_progress', entity: 'performance_goal', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật tiến độ');
  },
  { module: 'performance' },
);
