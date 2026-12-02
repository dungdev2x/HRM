import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteProcessInstance, getProcessInstanceDetail } from '@/services/process.service';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getProcessInstanceDetail(parseId(params.id), user)), { module: 'processes' });

/** DELETE /api/processes/:id -> xoa phieu (quan tri quy trinh) */
export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const inst = await deleteProcessInstance(id, user);
    await writeAudit({ user, action: 'delete', entity: 'process_instance', entityId: id, description: inst.title, req });
    return ok(null, 'Đã xóa phiếu quy trình');
  },
  { module: 'processes', action: 'manage' },
);
