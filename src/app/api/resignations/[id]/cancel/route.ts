import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { cancelResignation } from '@/services/resignation.service';

type Params = { id: string };

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelResignation(id, user, await getAccessScope(user, 'resignations'));
    await writeAudit({ user, action: 'cancel', entity: 'resignation', entityId: id, req });
    return ok({ id }, 'Đã hủy đơn');
  },
  { module: 'resignations' },
);
