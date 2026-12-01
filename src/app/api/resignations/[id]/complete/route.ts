import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { completeResignation } from '@/services/resignation.service';
import { resignationCompleteSchema } from '@/validations/resignation';

type Params = { id: string };

/** POST /api/resignations/:id/complete -> hoan tat thu tuc nghi viec */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const raw: unknown = await req.json().catch(() => ({}));
    const input = resignationCompleteSchema.parse(raw ?? {});
    await completeResignation(id, input, user);
    await writeAudit({ user, action: 'complete', entity: 'resignation', entityId: id, changes: input, req });
    return ok({ id }, 'Đã hoàn tất thủ tục nghỉ việc');
  },
  { module: 'resignations', action: 'manage' },
);
