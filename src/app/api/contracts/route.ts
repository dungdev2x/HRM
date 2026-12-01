import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createContract, listContracts } from '@/services/contract.service';
import type { ContractStatus, ContractType } from '@/types';
import { contractSchema } from '@/validations/contract';

/** GET /api/contracts?search=&status=&contract_type=&employee_id=&expiring_days= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const { page, pageSize } = parseListQuery(req);
    return ok(
      await listContracts(
        {
          search: sp.get('search') ?? undefined,
          status: (sp.get('status') || undefined) as ContractStatus | undefined,
          contract_type: (sp.get('contract_type') || undefined) as ContractType | undefined,
          employee_id: Number(sp.get('employee_id')) || undefined,
          expiring_days: Number(sp.get('expiring_days')) || undefined,
        },
        page,
        pageSize,
      ),
    );
  },
  { module: 'contracts' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, contractSchema);
    const id = await createContract(input, user);
    await writeAudit({ user, action: 'create', entity: 'contract', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'contracts', action: 'manage' },
);
