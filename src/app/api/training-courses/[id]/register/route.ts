import { created, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { enrollEmployee } from '@/services/training.service';

/** POST /api/training-courses/:id/register - nhan vien tu dang ky */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    if (!user.employee_id) throw new AppError('Tài khoản chưa liên kết hồ sơ nhân viên', 400);
    const courseId = parseId(params.id);
    const id = await enrollEmployee(courseId, user.employee_id, true);
    await writeAudit({ user, action: 'self_register', entity: 'training_enrollment', entityId: id, changes: { course_id: courseId }, req });
    return created({ id }, 'Đăng ký khóa học thành công');
  },
  { module: 'training' },
);
