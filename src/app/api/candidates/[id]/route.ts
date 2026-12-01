import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteCandidate, getCandidate, updateCandidate } from '@/services/recruitment.service';
import { candidateSchema } from '@/validations/recruitment';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getCandidate(parseId(params.id))), {
  module: 'recruitment',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, candidateSchema);
    await updateCandidate(id, input);
    await writeAudit({ user, action: 'update', entity: 'candidate', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'recruitment', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteCandidate(id);
    await writeAudit({ user, action: 'delete', entity: 'candidate', entityId: id, req });
    return ok(null, 'Đã xóa ứng viên');
  },
  { module: 'recruitment', action: 'manage' },
);
