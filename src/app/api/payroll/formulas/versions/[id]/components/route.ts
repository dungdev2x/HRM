import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createComponent, listComponents } from '@/services/payroll-formula.service';
import { formulaComponentSchema } from '@/validations/payroll-formula';

type Params = { id: string };

/** GET /api/payroll/formulas/versions/:id/components */
export const GET = withAuth<Params>(async ({ params }) => ok(await listComponents(parseId(params.id))), {
  module: 'payroll',
  action: 'manage',
});

/** POST /api/payroll/formulas/versions/:id/components -> them thanh phan (tu choi neu cong thuc loi / tao vong) */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const versionId = parseId(params.id);
    const input = await parseBody(req, formulaComponentSchema);
    const id = await createComponent(versionId, input);
    await writeAudit({ user, action: 'create', entity: 'payroll_formula_component', entityId: id, changes: { version_id: versionId, ...input }, req });
    return created({ id }, 'Đã thêm thành phần lương');
  },
  { module: 'payroll', action: 'manage' },
);
