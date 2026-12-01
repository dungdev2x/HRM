import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createAllowanceType, listAllowanceTypes } from '@/services/allowance.service';
import { allowanceTypeSchema } from '@/validations/payroll';

export const GET = withAuth(
  async ({ req }) => ok(await listAllowanceTypes(req.nextUrl.searchParams.get('active') === '1')),
  { module: 'allowances' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, allowanceTypeSchema);
    const id = await createAllowanceType(input);
    await writeAudit({ user, action: 'create', entity: 'allowance_type', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'allowances', action: 'manage' },
);
