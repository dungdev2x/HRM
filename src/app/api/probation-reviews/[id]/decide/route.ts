import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { decideProbation } from '@/services/probation.service';
import { probationDecisionSchema } from '@/validations/onboarding';

/** POST: HR quyet dinh ket qua thu viec */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, probationDecisionSchema);
    const result = await decideProbation(id, input, user);
    await writeAudit({ user, action: 'decide', entity: 'probation_review', entityId: id, changes: input, req });
    return ok({ id, ...result }, 'Đã chốt kết quả thử việc');
  },
  { module: 'onboarding', action: 'manage' },
);
