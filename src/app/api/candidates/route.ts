import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createCandidate, listCandidates } from '@/services/recruitment.service';
import { candidateSchema } from '@/validations/recruitment';

/** GET /api/candidates?search=&job_posting_id=&stage=&source=&page=&pageSize= */
export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listCandidates({
        search: q.search,
        job_posting_id: sp.get('job_posting_id') ?? undefined,
        stage: sp.get('stage') ?? undefined,
        source: sp.get('source') ?? undefined,
        page: q.page,
        pageSize: q.pageSize,
      }),
    );
  },
  { module: 'recruitment' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, candidateSchema);
    const id = await createCandidate(input);
    await writeAudit({ user, action: 'create', entity: 'candidate', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'recruitment', action: 'manage' },
);
