import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { cancelProfileRequest } from '@/services/profile-request.service';

export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await cancelProfileRequest(id, user);
    await writeAudit({ user, action: 'cancel', entity: 'profile_change_request', entityId: id, req });
    return ok({ id }, 'Đã hủy đề nghị');
  },
  { module: 'profile_requests' },
);
