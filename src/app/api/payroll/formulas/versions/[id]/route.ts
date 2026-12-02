import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteVersion, getVersion, listComponents, updateVersion } from '@/services/payroll-formula.service';
import { formulaVersionSchema } from '@/validations/payroll-formula';

type Params = { id: string };

/** GET /api/payroll/formulas/versions/:id -> phien ban + cac thanh phan */
export const GET = withAuth<Params>(
  async ({ params }) => {
    const id = parseId(params.id);
    return ok({ version: await getVersion(id), components: await listComponents(id) });
  },
  { module: 'payroll', action: 'manage' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, formulaVersionSchema);
    await updateVersion(id, input);
    await writeAudit({ user, action: 'update', entity: 'payroll_formula_version', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật phiên bản');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteVersion(id);
    await writeAudit({ user, action: 'delete', entity: 'payroll_formula_version', entityId: id, req });
    return ok({ id }, 'Đã xóa phiên bản');
  },
  { module: 'payroll', action: 'manage' },
);
