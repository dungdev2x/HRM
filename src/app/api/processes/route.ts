import { ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { listProcessInstances, startProcessInstance, type ProcessInstanceFilter } from '@/services/process.service';
import { processStartSchema } from '@/validations/process';

/** GET /api/processes?search=&status=&template_id=&mine=assigned|requested|overdue */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const q = parseListQuery(req);
    const filter: ProcessInstanceFilter = {
      search: q.search,
      status: sp.get('status') ?? undefined,
      template_id: Number(sp.get('template_id')) || undefined,
      mine: sp.get('mine') ?? undefined,
    };
    return ok(await listProcessInstances(user, filter, q.page, q.pageSize));
  },
  { module: 'processes' },
);

/** POST /api/processes -> khoi tao phieu quy trinh tu mau */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, processStartSchema);
    const id = await startProcessInstance(user, input);
    await writeAudit({ user, action: 'create', entity: 'process_instance', entityId: id, changes: input, req });
    return ok({ id }, 'Đã khởi tạo quy trình');
  },
  { module: 'processes' },
);
