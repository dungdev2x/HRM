import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { manualAdjust } from '@/services/points.service';
import { manualPointsSchema } from '@/validations/social';

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, manualPointsSchema);
    await manualAdjust(user, input);
    await writeAudit({ user, action: 'adjust_points', entity: 'points_ledger', entityId: input.employee_id, changes: input, req });
    return ok(null, 'Đã điều chỉnh điểm');
  },
  { module: 'points', action: 'manage' },
);
