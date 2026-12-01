import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteContract, getContract, updateContract } from '@/services/contract.service';
import { contractSchema } from '@/validations/contract';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getContract(parseId(params.id))), { module: 'contracts' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, contractSchema);
    await updateContract(id, input, user);
    await writeAudit({ user, action: 'update', entity: 'contract', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật hợp đồng thành công');
  },
  { module: 'contracts', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteContract(id);
    await writeAudit({ user, action: 'delete', entity: 'contract', entityId: id, req });
    return ok(null, 'Đã xóa hợp đồng');
  },
  { module: 'contracts', action: 'manage' },
);
