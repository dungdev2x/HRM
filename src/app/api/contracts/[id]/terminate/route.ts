import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { todayString } from '@/lib/format';
import { terminateContract } from '@/services/contract.service';
import { terminateContractSchema } from '@/validations/contract';

type Params = { id: string };

/** POST /api/contracts/:id/terminate { terminated_date?, termination_reason } */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const input = terminateContractSchema.parse({ terminated_date: todayString(), ...raw });
    await terminateContract(id, input);
    await writeAudit({ user, action: 'terminate', entity: 'contract', entityId: id, changes: input, req });
    return ok({ id }, 'Đã chấm dứt hợp đồng');
  },
  { module: 'contracts', action: 'manage' },
);
