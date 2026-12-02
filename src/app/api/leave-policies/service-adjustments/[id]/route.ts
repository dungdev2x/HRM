import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteServiceAdjustment } from '@/services/leave-policy.service';

type Params = { id: string };

/** DELETE /api/leave-policies/service-adjustments/:id */
export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const row = await deleteServiceAdjustment(id);
    await writeAudit({ user, action: 'delete', entity: 'leave_service_adjustment', entityId: id, changes: { ...row }, req });
    return ok({ id }, 'Đã xóa điều chỉnh thâm niên');
  },
  { module: 'leave', action: 'manage' },
);
