import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteExpenseCategory, getExpenseCategory, updateExpenseCategory } from '@/services/finance.service';
import { expenseCategorySchema } from '@/validations/finance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getExpenseCategory(parseId(params.id))), { module: 'finance' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, expenseCategorySchema);
    await updateExpenseCategory(id, input);
    await writeAudit({ user, action: 'update', entity: 'expense_category', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'finance', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteExpenseCategory(id);
    await writeAudit({ user, action: 'delete', entity: 'expense_category', entityId: id, req });
    return ok(null, 'Đã xóa danh mục');
  },
  { module: 'finance', action: 'manage' },
);
