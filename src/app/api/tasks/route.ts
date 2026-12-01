import { ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createTask, listTaskBoard, listTasks, type TaskFilter } from '@/services/task.service';
import { taskSchema } from '@/validations/task';

/** GET /api/tasks?board=1&search=&status=&priority=&assignee_id=&department_id=&mine= */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const q = parseListQuery(req);
    const filter: TaskFilter = {
      search: q.search,
      status: sp.get('status') ?? undefined,
      priority: sp.get('priority') ?? undefined,
      assignee_id: Number(sp.get('assignee_id')) || undefined,
      department_id: Number(sp.get('department_id')) || undefined,
      mine: sp.get('mine') ?? undefined,
    };
    if (sp.get('board') === '1') return ok(await listTaskBoard(user, filter));
    return ok(await listTasks(user, filter, q.page, q.pageSize));
  },
  { module: 'tasks' },
);

/** POST /api/tasks -> tao cong viec */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, taskSchema);
    const id = await createTask(user, input);
    await writeAudit({ user, action: 'create', entity: 'task', entityId: id, description: input.title, req });
    return ok({ id }, 'Đã tạo công việc');
  },
  { module: 'tasks' },
);
