import { ok, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { refreshExpiredContracts } from '@/services/contract.service';

/** POST /api/contracts/refresh-status -> chuyen hop dong qua han sang 'expired' */
export const POST = withAuth(
  async ({ req, user }) => {
    const count = await refreshExpiredContracts();
    await writeAudit({ user, action: 'refresh_status', entity: 'contract', description: `Cập nhật ${count} hợp đồng hết hạn`, req });
    return ok({ count }, `Đã cập nhật ${count} hợp đồng hết hạn`);
  },
  { module: 'contracts', action: 'manage' },
);
