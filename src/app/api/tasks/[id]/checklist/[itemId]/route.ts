import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { deleteChecklistItem, updateChecklistItem } from '@/services/task.service';
import { checklistUpdateSchema } from '@/validations/task';

type Params = { id: string; itemId: string };

/** PUT /api/tasks/:id/checklist/:itemId { content?, is_done? } */
export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const input = await parseBody(req, checklistUpdateSchema);
    await updateChecklistItem(parseId(params.id), parseId(params.itemId), user, input);
    return ok(null);
  },
  { module: 'tasks' },
);

export const DELETE = withAuth<Params>(
  async ({ params, user }) => {
    await deleteChecklistItem(parseId(params.id), parseId(params.itemId), user);
    return ok(null, 'Đã xóa mục checklist');
  },
  { module: 'tasks' },
);
