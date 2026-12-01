import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createDelegation, listDelegations } from '@/services/approval-workflow.service';
import { delegationSchema } from '@/validations/approval';

/** Uy quyen duyet: moi nguoi tu uy quyen duyet cua minh; quan tri (approvals:manage) xem/tao cho moi nguoi */
export const GET = withAuth(async ({ user }) => ok(await listDelegations(user)), { module: 'approvals' });

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, delegationSchema);
    const id = await createDelegation(input, user);
    await writeAudit({ user, action: 'create', entity: 'approval_delegation', entityId: id, changes: input, req });
    return created({ id }, 'Đã tạo ủy quyền duyệt');
  },
  { module: 'approvals' },
);
