import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createSalaryAdvance, listSalaryAdvances } from '@/services/salary-advance.service';
import { salaryAdvanceSchema } from '@/validations/finance';

/** GET /api/salary-advances?status=&from=&to=&search=&page= */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listSalaryAdvances(
        user,
        { status: sp.get('status') ?? undefined, from: sp.get('from') ?? undefined, to: sp.get('to') ?? undefined, search: q.search },
        q.page,
        q.pageSize,
      ),
    );
  },
  { module: 'finance' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, salaryAdvanceSchema);
    const id = await createSalaryAdvance(input, user);
    await writeAudit({ user, action: 'create', entity: 'salary_advance', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đề nghị tạm ứng');
  },
  { module: 'finance' },
);
