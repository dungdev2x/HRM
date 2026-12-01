import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { enrollEmployee, getCourse, listEnrollmentsByCourse } from '@/services/training.service';
import { enrollmentCreateSchema } from '@/validations/training';

type Params = { id: string };

/** GET danh sach hoc vien (HR) */
export const GET = withAuth<Params>(
  async ({ params }) => {
    const id = parseId(params.id);
    await getCourse(id);
    return ok(await listEnrollmentsByCourse(id));
  },
  { module: 'training', action: 'manage' },
);

/** POST { employee_id } - HR them hoc vien */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const courseId = parseId(params.id);
    const { employee_id } = await parseBody(req, enrollmentCreateSchema);
    const id = await enrollEmployee(courseId, employee_id, false);
    await writeAudit({ user, action: 'enroll', entity: 'training_enrollment', entityId: id, changes: { course_id: courseId, employee_id }, req });
    return created({ id }, 'Đã thêm học viên');
  },
  { module: 'training', action: 'manage' },
);
