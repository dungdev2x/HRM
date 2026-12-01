import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteKudos } from '@/services/kudos.service';

export const DELETE = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteKudos(id, user);
    await writeAudit({ user, action: 'delete', entity: 'kudos', entityId: id, req });
    return ok(null, 'Đã xóa lời cảm ơn');
  },
  { module: 'engagement' },
);
