import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createCourse, listCourses } from '@/services/training.service';
import { trainingCourseSchema } from '@/validations/training';

/** GET /api/training-courses?search=&status=&course_type= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(
      await listCourses({
        search: sp.get('search') ?? undefined,
        status: sp.get('status') ?? undefined,
        course_type: sp.get('course_type') ?? undefined,
      }),
    );
  },
  { module: 'training' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, trainingCourseSchema);
    const id = await createCourse(input);
    await writeAudit({ user, action: 'create', entity: 'training_course', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'training', action: 'manage' },
);
