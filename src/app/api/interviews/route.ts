import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createInterview, listInterviews } from '@/services/recruitment.service';
import { interviewSchema } from '@/validations/recruitment';

/** GET /api/interviews?from=&to=&result=&candidate_id= */
export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const candidateId = Number(sp.get('candidate_id'));
    return ok(
      await listInterviews({
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
        result: sp.get('result') ?? undefined,
        candidate_id: candidateId > 0 ? candidateId : undefined,
        page: q.page,
        pageSize: q.pageSize,
      }),
    );
  },
  { module: 'recruitment' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, interviewSchema);
    const id = await createInterview(input);
    await writeAudit({ user, action: 'create', entity: 'interview', entityId: id, changes: input, req });
    return created({ id }, 'Đã đặt lịch phỏng vấn');
  },
  { module: 'recruitment', action: 'manage' },
);
