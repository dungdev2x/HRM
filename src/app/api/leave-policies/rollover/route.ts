import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { formatDays } from '@/lib/leave-policy/engine';
import { previewRollover, rolloverYear } from '@/services/leave-policy.service';
import { policyYearActionSchema } from '@/validations/leave-policy';

/** GET /api/leave-policies/rollover?leave_type_id=&from_year= - xem truoc ket chuyen */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const leaveTypeId = Number(sp.get('leave_type_id'));
    const fromYear = Number(sp.get('from_year'));
    if (!leaveTypeId || !fromYear) throw new AppError('Thiếu loại phép hoặc năm', 400);
    return ok(await previewRollover(leaveTypeId, fromYear));
  },
  { module: 'leave', action: 'manage' },
);

/** POST /api/leave-policies/rollover { leave_type_id, year } - ket chuyen phep tu nam `year` sang nam sau */
export const POST = withAuth(
  async ({ req, user }) => {
    const { leave_type_id, year } = await parseBody(req, policyYearActionSchema);
    const r = await rolloverYear(leave_type_id, year);
    await writeAudit({ user, action: 'rollover', entity: 'leave_balance', description: `Kết chuyển phép năm ${year} sang ${year + 1}`, changes: { ...r }, req });
    const skipped = r.skipped ? `; giữ nguyên ${r.skipped} quỹ phép đã xử lý hết hạn` : '';
    return ok(
      r,
      `Đã kết chuyển ${formatDays(r.totalCarry)} ngày cho ${r.employees} nhân viên sang năm ${r.toYear}; ${formatDays(r.totalForfeited)} ngày vượt mức không được chuyển${skipped}`,
    );
  },
  { module: 'leave', action: 'manage' },
);
