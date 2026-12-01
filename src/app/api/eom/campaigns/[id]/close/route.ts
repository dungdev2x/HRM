import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { closeCampaign } from '@/services/eom.service';
import { closeCampaignSchema } from '@/validations/social';

export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, closeCampaignSchema);
    const winner = await closeCampaign(id, user, input);
    await writeAudit({ user, action: 'close', entity: 'eom_campaign', entityId: id, changes: { winner_employee_id: winner }, req });
    return ok({ id, winner_employee_id: winner }, winner ? 'Đã công bố Nhân viên của tháng' : 'Đã kết thúc đợt bình chọn (không có người thắng)');
  },
  { module: 'social', action: 'manage' },
);
