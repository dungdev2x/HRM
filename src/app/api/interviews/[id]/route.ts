import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteInterview, getInterview, updateInterview } from '@/services/recruitment.service';
import { interviewSchema } from '@/validations/recruitment';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getInterview(parseId(params.id))), {
  module: 'recruitment',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, interviewSchema);
    await updateInterview(id, input);
    await writeAudit({ user, action: 'update', entity: 'interview', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'recruitment', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteInterview(id);
    await writeAudit({ user, action: 'delete', entity: 'interview', entityId: id, req });
    return ok(null, 'Đã xóa lịch phỏng vấn');
  },
  { module: 'recruitment', action: 'manage' },
);
