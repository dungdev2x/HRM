import { fail, ok, parseId, withAuth } from '@/lib/api';
import { can } from '@/lib/permissions';
import { getEmployeeAsOf } from '@/services/employee-change.service';
import { getEmployeeForUser } from '@/services/employee.service';

type Params = { id: string };

/** Ho so tai 1 ngay: GET /api/employees/5/as-of?date=2025-06-30 */
export const GET = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const date = req.nextUrl.searchParams.get('date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('Ngày không đúng định dạng (YYYY-MM-DD)', 400);
    await getEmployeeForUser(id, user);
    const includeSalary = can(user.role, 'employees', 'manage') || can(user.role, 'payroll', 'manage');
    return ok(await getEmployeeAsOf(id, date, { includeSalary }));
  },
  { module: 'employees' },
);
