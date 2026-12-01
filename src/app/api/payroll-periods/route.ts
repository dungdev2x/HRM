import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createPeriod, listPeriods } from '@/services/payroll.service';
import { payrollPeriodSchema } from '@/validations/payroll';

/** GET /api/payroll-periods?year=&status=&page= */
export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listPeriods({
        year: Number(sp.get('year')) || undefined,
        status: sp.get('status') ?? undefined,
        page: q.page,
        pageSize: q.pageSize,
      }),
    );
  },
  { module: 'payroll', action: 'manage' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, payrollPeriodSchema);
    const id = await createPeriod(input);
    await writeAudit({ user, action: 'create', entity: 'payroll_period', entityId: id, changes: input, req });
    return created({ id }, 'Đã tạo kỳ lương');
  },
  { module: 'payroll', action: 'manage' },
);
