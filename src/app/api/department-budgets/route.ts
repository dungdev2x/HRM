import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createBudget, listBudgets } from '@/services/finance.service';
import { departmentBudgetSchema } from '@/validations/finance';

/** GET /api/department-budgets?year=&department_id= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const year = Number(sp.get('year')) || undefined;
    return ok(await listBudgets({ year, department_id: sp.get('department_id') ?? undefined }));
  },
  { module: 'finance', action: 'manage' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, departmentBudgetSchema);
    const id = await createBudget(input);
    await writeAudit({ user, action: 'create', entity: 'department_budget', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'finance', action: 'manage' },
);
