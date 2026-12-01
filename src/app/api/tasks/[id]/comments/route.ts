import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { addTaskComment } from '@/services/task.service';
import { taskCommentSchema } from '@/validations/task';

/** POST /api/tasks/:id/comments { content } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const { content } = await parseBody(req, taskCommentSchema);
    const id = await addTaskComment(parseId(params.id), user, content);
    return ok({ id }, 'Đã gửi bình luận');
  },
  { module: 'tasks' },
);
