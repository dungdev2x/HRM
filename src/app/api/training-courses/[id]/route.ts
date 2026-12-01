import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteCourse, getCourse, updateCourse } from '@/services/training.service';
import { trainingCourseSchema } from '@/validations/training';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getCourse(parseId(params.id))), { module: 'training' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, trainingCourseSchema);
    await updateCourse(id, input);
    await writeAudit({ user, action: 'update', entity: 'training_course', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'training', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteCourse(id);
    await writeAudit({ user, action: 'delete', entity: 'training_course', entityId: id, req });
    return ok(null, 'Đã xóa khóa đào tạo');
  },
  { module: 'training', action: 'manage' },
);
