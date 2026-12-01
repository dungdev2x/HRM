import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { copyPreviousWeek, getWeekSchedule, moveScheduleCell, setScheduleCells } from '@/services/shift-schedule.service';
import { scheduleActionSchema, scheduleSetSchema } from '@/validations/shift-schedule';

/** GET /api/shift-schedule?week=YYYY-MM-DD&department_id=&search= */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    return ok(
      await getWeekSchedule(user, {
        week: sp.get('week') ?? undefined,
        department_id: Number(sp.get('department_id')) || undefined,
        search: sp.get('search') ?? undefined,
      }),
    );
  },
  { module: 'shifts' },
);

/** PUT /api/shift-schedule { employee_id, date, shift_id | null } */
export const PUT = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, scheduleSetSchema);
    await setScheduleCells(user, [{ employee_id: input.employee_id, date: input.date }], input.shift_id);
    await writeAudit({ user, action: 'schedule_set', entity: 'shift_schedule', entityId: input.employee_id, changes: input, req });
    return ok(null, input.shift_id ? 'Đã gán ca' : 'Đã xóa ca điều chỉnh');
  },
  { module: 'shifts', action: 'manage' },
);

/** POST /api/shift-schedule { action: 'bulk' | 'move' | 'copy_week', ... } */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, scheduleActionSchema);
    if (input.action === 'bulk') {
      const n = await setScheduleCells(user, input.cells, input.shift_id);
      await writeAudit({ user, action: 'schedule_bulk', entity: 'shift_schedule', changes: { cells: input.cells.length, shift_id: input.shift_id }, req });
      return ok({ changed: n }, input.shift_id ? `Đã gán ca cho ${input.cells.length} ô` : `Đã xóa ca điều chỉnh ở ${input.cells.length} ô`);
    }
    if (input.action === 'off') {
      const n = await setScheduleCells(user, input.cells, 'off');
      await writeAudit({ user, action: 'schedule_off', entity: 'shift_schedule', changes: { cells: input.cells }, req });
      return ok({ changed: n }, `Đã xóa ca ở ${input.cells.length} ô (nghỉ ngày đó)`);
    }
    if (input.action === 'move') {
      await moveScheduleCell(user, input.from, input.to, input.shift_id);
      await writeAudit({ user, action: 'schedule_move', entity: 'shift_schedule', changes: input, req });
      return ok(null, 'Đã chuyển ca');
    }
    const n = await copyPreviousWeek(user, input.week, input.employee_ids);
    await writeAudit({ user, action: 'schedule_copy_week', entity: 'shift_schedule', changes: { week: input.week, copied: n }, req });
    return ok({ copied: n }, n ? `Đã sao chép ${n} ca điều chỉnh từ tuần trước` : 'Tuần trước không có ca điều chỉnh nào');
  },
  { module: 'shifts', action: 'manage' },
);
