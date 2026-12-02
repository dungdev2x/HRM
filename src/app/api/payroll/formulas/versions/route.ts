import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createVersion, listVersions } from '@/services/payroll-formula.service';
import { formulaVersionSchema } from '@/validations/payroll-formula';

/** GET /api/payroll/formulas/versions */
export const GET = withAuth(async () => ok(await listVersions()), { module: 'payroll', action: 'manage' });

/** POST /api/payroll/formulas/versions -> tao phien ban (tuy chon sao chep thanh phan tu copy_from_id) */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, formulaVersionSchema);
    const id = await createVersion(input, user);
    await writeAudit({ user, action: 'create', entity: 'payroll_formula_version', entityId: id, changes: input, req });
    return created({ id }, 'Đã tạo phiên bản công thức');
  },
  { module: 'payroll', action: 'manage' },
);
