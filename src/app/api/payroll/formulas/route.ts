import { ok, withAuth } from '@/lib/api';
import { FUNCTIONS, PAYROLL_VARIABLES, VARIABLE_GROUP_LABELS } from '@/lib/formula';
import { listVersions } from '@/services/payroll-formula.service';

/** GET /api/payroll/formulas -> danh sach phien ban + danh muc bien, ham dung trong cong thuc */
export const GET = withAuth(
  async () =>
    ok({
      versions: await listVersions(),
      variables: PAYROLL_VARIABLES.map((v) => ({ ...v, group_label: VARIABLE_GROUP_LABELS[v.group] })),
      functions: Object.values(FUNCTIONS).map(({ name, signature, description, example }) => ({ name, signature, description, example })),
    }),
  { module: 'payroll', action: 'manage' },
);
