import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { can } from '@/lib/permissions';
import { getEnrollment, removeEnrollment, updateEnrollment } from '@/services/training.service';
import { enrollmentUpdateSchema } from '@/validations/training';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const enrollment = await getEnrollment(parseId(params.id));
    if (!can(user.role, 'training', 'manage') && enrollment.employee_id !== user.employee_id) throw new ForbiddenError();
    return ok(enrollment);
  },
  { module: 'training' },
);

/** PUT - HR cap nhat trang thai / diem / chung chi */
export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, enrollmentUpdateSchema);
    await updateEnrollment(id, input);
    await writeAudit({ user, action: 'update', entity: 'training_enrollment', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'training', action: 'manage' },
);

/** DELETE - HR xoa; nhan vien huy dang ky cua minh */
export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const result = await removeEnrollment(id, user);
    await writeAudit({ user, action: result === 'deleted' ? 'delete' : 'cancel', entity: 'training_enrollment', entityId: id, req });
    return ok(null, result === 'deleted' ? 'Đã xóa học viên khỏi khóa học' : 'Đã hủy đăng ký');
  },
  { module: 'training' },
);
