import { created, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createServiceAdjustment } from '@/services/leave-policy.service';
import { serviceAdjustmentSchema } from '@/validations/leave-policy';

/** POST /api/leave-policies/service-adjustments { employee_id, months, reason } - dieu chinh tham nien */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, serviceAdjustmentSchema);
    const id = await createServiceAdjustment(input, user.id);
    await writeAudit({ user, action: 'create', entity: 'leave_service_adjustment', entityId: id, changes: input, req });
    return created({ id }, 'Đã lưu điều chỉnh thâm niên');
  },
  { module: 'leave', action: 'manage' },
);
