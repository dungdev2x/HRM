import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createEmployeeAllowance, listEmployeeAllowances } from '@/services/allowance.service';
import { employeeAllowanceSchema } from '@/validations/payroll';

/** GET /api/employee-allowances?search=&allowance_type_id=&employee_id=&active=1&page= */
export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listEmployeeAllowances({
        search: q.search,
        allowance_type_id: Number(sp.get('allowance_type_id')) || undefined,
        employee_id: Number(sp.get('employee_id')) || undefined,
        active: sp.get('active') ?? undefined,
        page: q.page,
        pageSize: q.pageSize,
      }),
    );
  },
  { module: 'allowances' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, employeeAllowanceSchema);
    const id = await createEmployeeAllowance(input);
    await writeAudit({ user, action: 'create', entity: 'employee_allowance', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'allowances', action: 'manage' },
);
