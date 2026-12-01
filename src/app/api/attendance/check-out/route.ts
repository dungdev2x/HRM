import { getClientIp, ok, withAuth } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { checkOut } from '@/services/attendance.service';

/** POST /api/attendance/check-out - nhan vien tu cham cong ra */
export const POST = withAuth(
  async ({ req, user }) => {
    if (!user.employee_id) throw new AppError('Tài khoản chưa liên kết hồ sơ nhân viên', 422);
    const record = await checkOut(user.employee_id, getClientIp(req));
    return ok(record, 'Chấm công ra thành công');
  },
  { module: 'attendance' },
);
