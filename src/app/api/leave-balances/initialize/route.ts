import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { initializeYearBalances } from '@/services/leave-balance.service';
import { initializeBalancesSchema } from '@/validations/leave';

/** POST /api/leave-balances/initialize { year } - khoi tao quy phep nam cho toan bo nhan vien */
export const POST = withAuth(
  async ({ req, user }) => {
    const { year } = await parseBody(req, initializeBalancesSchema);
    const result = await initializeYearBalances(year);
    await writeAudit({ user, action: 'initialize', entity: 'leave_balance', description: `Khởi tạo quỹ phép năm ${year}`, changes: { ...result }, req });
    return ok(result, `Đã khởi tạo ${result.balances} quỹ phép cho ${result.employees} nhân viên`);
  },
  { module: 'leave', action: 'manage' },
);
