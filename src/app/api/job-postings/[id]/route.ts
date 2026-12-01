import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteJobPosting, getJobPosting, updateJobPosting } from '@/services/recruitment.service';
import { jobPostingSchema } from '@/validations/recruitment';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getJobPosting(parseId(params.id))), {
  module: 'recruitment',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, jobPostingSchema);
    await updateJobPosting(id, input);
    await writeAudit({ user, action: 'update', entity: 'job_posting', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'recruitment', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteJobPosting(id);
    await writeAudit({ user, action: 'delete', entity: 'job_posting', entityId: id, req });
    return ok(null, 'Đã xóa tin tuyển dụng');
  },
  { module: 'recruitment', action: 'manage' },
);
