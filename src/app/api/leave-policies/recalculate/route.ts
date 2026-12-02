import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { formatDays } from '@/lib/leave-policy/engine';
import { recalculateBalances } from '@/services/leave-policy.service';
import { policyYearActionSchema } from '@/validations/leave-policy';

/** POST /api/leave-policies/recalculate { leave_type_id, year } - tinh lai quy phep theo chinh sach (idempotent) */
export const POST = withAuth(
  async ({ req, user }) => {
    const { leave_type_id, year } = await parseBody(req, policyYearActionSchema);
    const r = await recalculateBalances(leave_type_id, year);
    await writeAudit({ user, action: 'recalculate', entity: 'leave_balance', description: `Tính lại quỹ phép năm ${year} theo chính sách`, changes: { ...r }, req });
    const flagged = r.flagged ? `; ${r.flagged} quỹ phép âm cần xem xét` : '';
    return ok(r, `Đã tính lại quỹ phép năm ${year} cho ${r.employees} nhân viên (thay đổi ${r.totalDelta > 0 ? '+' : ''}${formatDays(r.totalDelta)} ngày${flagged})`);
  },
  { module: 'leave', action: 'manage' },
);
