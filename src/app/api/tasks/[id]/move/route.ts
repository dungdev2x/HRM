import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { moveTask } from '@/services/task.service';
import { TASK_STATUS_LABELS } from '@/types/task';
import { taskMoveSchema } from '@/validations/task';

/** POST /api/tasks/:id/move { status, order? } -> doi cot kanban (+ thu tu trong cot) */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const input = await parseBody(req, taskMoveSchema);
    await moveTask(parseId(params.id), user, input);
    return ok(null, `Đã chuyển sang "${TASK_STATUS_LABELS[input.status]}"`);
  },
  { module: 'tasks' },
);
