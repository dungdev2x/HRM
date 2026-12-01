import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteTask, getTaskDetail, updateTask } from '@/services/task.service';
import { taskSchema } from '@/validations/task';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getTaskDetail(parseId(params.id), user)), { module: 'tasks' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, taskSchema);
    await updateTask(id, user, input);
    await writeAudit({ user, action: 'update', entity: 'task', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật công việc');
  },
  { module: 'tasks' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteTask(id, user);
    await writeAudit({ user, action: 'delete', entity: 'task', entityId: id, req });
    return ok(null, 'Đã xóa công việc');
  },
  { module: 'tasks' },
);
