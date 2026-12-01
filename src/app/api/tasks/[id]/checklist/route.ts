import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { addChecklistItem } from '@/services/task.service';
import { checklistCreateSchema } from '@/validations/task';

/** POST /api/tasks/:id/checklist { content } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const { content } = await parseBody(req, checklistCreateSchema);
    const id = await addChecklistItem(parseId(params.id), user, content);
    return ok({ id }, 'Đã thêm mục checklist');
  },
  { module: 'tasks' },
);
