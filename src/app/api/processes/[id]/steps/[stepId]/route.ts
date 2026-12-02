import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { actOnProcessStep } from '@/services/process.service';
import { processStepActionSchema } from '@/validations/process';

type Params = { id: string; stepId: string };

/** POST /api/processes/:id/steps/:stepId { action: complete|skip|approve|reject, note } -> xu ly buoc dang thuc hien */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const stepId = parseId(params.stepId);
    const input = await parseBody(req, processStepActionSchema);
    const message = await actOnProcessStep(id, stepId, user, input);
    await writeAudit({ user, action: `step_${input.action}`, entity: 'process_instance', entityId: id, changes: { step_id: stepId, note: input.note }, req });
    return ok(null, message);
  },
  { module: 'processes' },
);
