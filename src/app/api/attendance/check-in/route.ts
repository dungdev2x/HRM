import { getClientIp, ok, withAuth } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { checkIn } from '@/services/attendance.service';

/** POST /api/attendance/check-in - nhan vien tu cham cong vao */
export const POST = withAuth(
  async ({ req, user }) => {
    if (!user.employee_id) throw new AppError('Tài khoản chưa liên kết hồ sơ nhân viên', 422);
    const record = await checkIn(user.employee_id, getClientIp(req));
    return ok(record, 'Chấm công vào thành công');
  },
  { module: 'attendance' },
);
