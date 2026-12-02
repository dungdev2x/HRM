import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { getEffectivePolicy, listPolicyVersions, recalculateBalances, savePolicy } from '@/services/leave-policy.service';
import { policySaveSchema } from '@/validations/leave-policy';

/** GET /api/leave-policies?leave_type_id=&year= - chinh sach dang hieu luc va cac phien ban */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const leaveTypeId = Number(sp.get('leave_type_id'));
    if (!Number.isInteger(leaveTypeId) || leaveTypeId <= 0) throw new AppError('Thiếu loại phép', 400);
    const year = Number(sp.get('year')) || new Date().getFullYear();
    const [effective, versions] = await Promise.all([getEffectivePolicy(leaveTypeId, year), listPolicyVersions(leaveTypeId)]);
    return ok({ effective, versions });
  },
  { module: 'leave', action: 'manage' },
);

/** PUT /api/leave-policies { policy, recalculate_year } - luu phien ban chinh sach theo nam hieu luc */
export const PUT = withAuth(
  async ({ req, user }) => {
    const { policy, recalculate_year } = await parseBody(req, policySaveSchema);
    const id = await savePolicy(policy, user.id);
    const recalc = recalculate_year ? await recalculateBalances(policy.leave_type_id, recalculate_year) : null;
    await writeAudit({
      user,
      action: 'update',
      entity: 'leave_accrual_policy',
      entityId: id,
      description: `Lưu chính sách phép "${policy.name}" (hiệu lực từ năm ${policy.effective_year})`,
      changes: { ...policy, recalculate: recalc },
      req,
    });
    const msg = recalc
      ? `Đã lưu chính sách và tính lại quỹ phép năm ${recalc.year} cho ${recalc.employees} nhân viên`
      : 'Đã lưu chính sách phép năm';
    return ok({ id, recalc }, msg);
  },
  { module: 'leave', action: 'manage' },
);
