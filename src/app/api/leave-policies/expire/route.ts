import { ok, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { formatDays } from '@/lib/leave-policy/engine';
import { processCarryOverExpiry } from '@/services/leave-policy.service';

/** POST /api/leave-policies/expire - huy phep chuyen sang da qua han (idempotent) */
export const POST = withAuth(
  async ({ req, user }) => {
    const r = await processCarryOverExpiry();
    if (r.balances > 0) {
      await writeAudit({ user, action: 'expire', entity: 'leave_balance', description: 'Hủy phép tồn hết hạn', changes: { ...r }, req });
    }
    return ok(r, r.balances ? `Đã xử lý ${r.balances} quỹ phép, hủy ${formatDays(r.expiredDays)} ngày phép tồn hết hạn` : 'Không có phép tồn nào đến hạn cần xử lý');
  },
  { module: 'leave', action: 'manage' },
);
