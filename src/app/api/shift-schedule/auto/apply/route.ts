import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { applyAutoSchedule } from '@/services/shift-auto-schedule.service';
import { autoScheduleApplySchema } from '@/validations/shift-schedule';

/**
 * POST /api/shift-schedule/auto/apply
 * { ...tham so nhu khi xem truoc, assignments: [{ employee_id, date, shift_id | null }] }
 * Kiem tra lai rang buoc cung tren du lieu moi nhat roi ghi chenh lech thanh ca dieu chinh (1 transaction).
 */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, autoScheduleApplySchema);
    const result = await applyAutoSchedule(user, input);
    await writeAudit({
      user,
      action: 'schedule_auto_apply',
      entity: 'shift_schedule',
      description: `Áp dụng phương án xếp ca tự động tuần ${input.week}`,
      changes: {
        week: input.week,
        department_id: input.department_id ?? null,
        options: input.options,
        demand: input.demand,
        ...result,
      },
      req,
    });
    return ok(
      result,
      result.written
        ? `Đã áp dụng phương án: ${result.shifts} ca được gán, ${result.days_off} ngày nghỉ`
        : 'Phương án trùng với lịch hiện tại, không có thay đổi nào',
    );
  },
  { module: 'shifts', action: 'manage' },
);
