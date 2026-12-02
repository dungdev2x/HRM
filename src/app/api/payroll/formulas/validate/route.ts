import { ok, parseBody, withAuth } from '@/lib/api';
import { validateFormulas } from '@/services/payroll-formula.service';
import { formulaValidateSchema } from '@/validations/payroll-formula';

/**
 * POST /api/payroll/formulas/validate
 * Body: { components: [{ code, formula, is_active? }] }
 * -> loi cu phap / tham chieu kem vi tri, phu thuoc tung thanh phan, thu tu tinh, chu trinh (neu co)
 */
export const POST = withAuth(
  async ({ req }) => ok(validateFormulas(await parseBody(req, formulaValidateSchema))),
  { module: 'payroll', action: 'manage' },
);
