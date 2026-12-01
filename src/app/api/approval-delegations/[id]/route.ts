import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { revokeDelegation } from '@/services/approval-workflow.service';

type Params = { id: string };

/** DELETE = thu hoi uy quyen */
export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await revokeDelegation(id, user);
    await writeAudit({ user, action: 'revoke', entity: 'approval_delegation', entityId: id, req });
    return ok(null, 'Đã thu hồi ủy quyền');
  },
  { module: 'approvals' },
);
