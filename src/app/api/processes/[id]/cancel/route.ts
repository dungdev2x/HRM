import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelProcessInstance } from '@/services/process.service';
import { processCancelSchema } from '@/validations/process';

/** POST /api/processes/:id/cancel { reason } -> huy phieu dang thuc hien */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const { reason } = await parseBody(req, processCancelSchema);
    const inst = await cancelProcessInstance(id, user, reason);
    await writeAudit({ user, action: 'cancel', entity: 'process_instance', entityId: id, description: inst.title, changes: { reason }, req });
    return ok(null, 'Đã hủy phiếu quy trình');
  },
  { module: 'processes' },
);
