import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createJobPosting, listJobPostings } from '@/services/recruitment.service';
import { jobPostingSchema } from '@/validations/recruitment';

/** GET /api/job-postings?search=&status=&department_id= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(
      await listJobPostings({
        search: sp.get('search') ?? undefined,
        status: sp.get('status') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
      }),
    );
  },
  { module: 'recruitment' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, jobPostingSchema);
    const id = await createJobPosting(input, user);
    await writeAudit({ user, action: 'create', entity: 'job_posting', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'recruitment', action: 'manage' },
);
