import { ok, parseBody, withAuth } from '@/lib/api';
import { previewFormulas } from '@/services/payroll-formula.service';
import { formulaPreviewSchema } from '@/validations/payroll-formula';

/**
 * POST /api/payroll/formulas/preview
 * Body: { version_id, period_id, employee_id } -> gia tri bien + tung buoc tinh thanh phan (khong ghi du lieu)
 */
export const POST = withAuth(
  async ({ req }) => ok(await previewFormulas(await parseBody(req, formulaPreviewSchema))),
  { module: 'payroll', action: 'manage' },
);
