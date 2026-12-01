import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createExpenseCategory, listExpenseCategories } from '@/services/finance.service';
import { expenseCategorySchema } from '@/validations/finance';

/** GET /api/expense-categories?search=&category_type= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await listExpenseCategories({ search: sp.get('search') ?? undefined, category_type: sp.get('category_type') ?? undefined }));
  },
  { module: 'finance' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, expenseCategorySchema);
    const id = await createExpenseCategory(input);
    await writeAudit({ user, action: 'create', entity: 'expense_category', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'finance', action: 'manage' },
);
