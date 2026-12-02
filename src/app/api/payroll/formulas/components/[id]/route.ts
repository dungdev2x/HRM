import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteComponent, updateComponent } from '@/services/payroll-formula.service';
import { formulaComponentSchema } from '@/validations/payroll-formula';

type Params = { id: string };

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, formulaComponentSchema);
    await updateComponent(id, input);
    await writeAudit({ user, action: 'update', entity: 'payroll_formula_component', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật thành phần lương');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteComponent(id);
    await writeAudit({ user, action: 'delete', entity: 'payroll_formula_component', entityId: id, req });
    return ok({ id }, 'Đã xóa thành phần lương');
  },
  { module: 'payroll', action: 'manage' },
);
