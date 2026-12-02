import { ok, parseBody, withAuth } from '@/lib/api';
import { previewAutoSchedule } from '@/services/shift-auto-schedule.service';
import { autoScheduleSchema } from '@/validations/shift-schedule';

/**
 * POST /api/shift-schedule/auto
 * { week, department_id?, search?, demand: [{ shift_id, counts[7] }], options } -> phuong an xem truoc (KHONG ghi DB)
 */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, autoScheduleSchema);
    const preview = await previewAutoSchedule(user, input);
    return ok(preview, `Đã tạo phương án: đáp ứng ${preview.score.coveragePct}% nhu cầu`);
  },
  { module: 'shifts', action: 'manage' },
);
