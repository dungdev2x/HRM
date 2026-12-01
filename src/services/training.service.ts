import 'server-only';
import { deleteRow, insertRow, query, queryOne, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { SessionUser, TrainingCourseWithStats, TrainingEnrollmentWithNames } from '@/types';
import type {
  EnrollmentFeedbackInput,
  EnrollmentUpdateInput,
  TrainingCourseInput,
} from '@/validations/training';

/** Cac trang thai dang chiem cho trong khoa hoc */
const ACTIVE_ENROLLMENT_SQL = "status IN ('registered','attending','completed','failed')";

const SELECT_COURSE = `
  SELECT c.*,
    (SELECT COUNT(*) FROM training_enrollments en WHERE en.course_id = c.id AND en.${ACTIVE_ENROLLMENT_SQL}) AS enrolled_count,
    (SELECT COUNT(*) FROM training_enrollments en WHERE en.course_id = c.id AND en.status = 'completed') AS completed_count,
    c.cost_per_person * (SELECT COUNT(*) FROM training_enrollments en WHERE en.course_id = c.id AND en.${ACTIVE_ENROLLMENT_SQL}) AS total_cost
  FROM training_courses c`;

export interface CourseFilter {
  search?: string;
  status?: string;
  course_type?: string;
}

export async function listCourses(filter: CourseFilter = {}): Promise<TrainingCourseWithStats[]> {
  const w = new WhereBuilder();
  w.like(['c.code', 'c.title', 'c.trainer'], filter.search);
  w.add('c.status = ?', filter.status);
  w.add('c.course_type = ?', filter.course_type);
  return query<TrainingCourseWithStats>(`${SELECT_COURSE} ${w.sql()} ORDER BY c.start_date DESC`, w.params);
}

export async function getCourse(id: number): Promise<TrainingCourseWithStats> {
  const row = await queryOne<TrainingCourseWithStats>(`${SELECT_COURSE} WHERE c.id = ?`, [id]);
  if (!row) throw new NotFoundError('Khóa đào tạo');
  return row;
}

export async function createCourse(input: TrainingCourseInput): Promise<number> {
  return insertRow('training_courses', { ...input });
}

export async function updateCourse(id: number, input: TrainingCourseInput): Promise<void> {
  const course = await getCourse(id);
  if (input.capacity !== null && input.capacity < course.enrolled_count) {
    throw new AppError(`Sức chứa không được nhỏ hơn số học viên hiện tại (${course.enrolled_count})`, 422, {
      capacity: ['Nhỏ hơn số học viên đã đăng ký'],
    });
  }
  await updateRow('training_courses', id, { ...input });
}

export async function deleteCourse(id: number): Promise<void> {
  const course = await getCourse(id);
  if (course.completed_count > 0) throw new ConflictError('Khóa học đã có học viên hoàn thành, không thể xóa');
  await deleteRow('training_courses', id);
}

/* ============================ HOC VIEN ============================ */

const SELECT_ENROLLMENT = `
  SELECT en.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
    c.title AS course_title, c.code AS course_code
  FROM training_enrollments en
  JOIN employees e ON e.id = en.employee_id
  JOIN training_courses c ON c.id = en.course_id
  LEFT JOIN departments d ON d.id = e.department_id`;

export async function listEnrollmentsByCourse(courseId: number): Promise<TrainingEnrollmentWithNames[]> {
  return query<TrainingEnrollmentWithNames>(`${SELECT_ENROLLMENT} WHERE en.course_id = ? ORDER BY e.full_name`, [courseId]);
}

export async function listEnrollmentsByEmployee(employeeId: number): Promise<TrainingEnrollmentWithNames[]> {
  return query<TrainingEnrollmentWithNames>(`${SELECT_ENROLLMENT} WHERE en.employee_id = ? ORDER BY c.start_date DESC`, [employeeId]);
}

export async function getEnrollment(id: number): Promise<TrainingEnrollmentWithNames> {
  const row = await queryOne<TrainingEnrollmentWithNames>(`${SELECT_ENROLLMENT} WHERE en.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đăng ký đào tạo');
  return row;
}

/** Them hoc vien vao khoa hoc. selfRegister = nhan vien tu dang ky (chi khi khoa dang ke hoach) */
export async function enrollEmployee(courseId: number, employeeId: number, selfRegister: boolean): Promise<number> {
  const course = await getCourse(courseId);
  if (course.status === 'cancelled' || course.status === 'completed') {
    throw new ConflictError('Khóa học đã kết thúc hoặc bị hủy');
  }
  if (selfRegister && course.status !== 'planned') throw new ConflictError('Khóa học đã bắt đầu, không thể tự đăng ký');
  if (course.capacity !== null && course.enrolled_count >= course.capacity) throw new ConflictError('Khóa học đã đủ số lượng học viên');

  const existing = await queryOne<{ id: number; status: string }>(
    'SELECT id, status FROM training_enrollments WHERE course_id = ? AND employee_id = ?',
    [courseId, employeeId],
  );
  let id: number;
  if (existing) {
    if (existing.status !== 'cancelled') throw new ConflictError('Nhân viên đã đăng ký khóa học này');
    await updateRow('training_enrollments', existing.id, { status: 'registered', score: null });
    id = existing.id;
  } else {
    id = await insertRow('training_enrollments', { course_id: courseId, employee_id: employeeId, status: 'registered' });
  }
  if (!selfRegister) {
    await notifyEmployee(employeeId, {
      title: 'Bạn được đăng ký khóa đào tạo',
      message: `Khóa "${course.title}" bắt đầu ngày ${course.start_date}.`,
      link: `/training/${courseId}`,
      type: 'info',
    });
  }
  return id;
}

export async function updateEnrollment(id: number, input: EnrollmentUpdateInput): Promise<void> {
  await getEnrollment(id);
  await updateRow('training_enrollments', id, { ...input });
}

/** Hoc vien gui phan hoi cho khoa hoc cua minh */
export async function submitEnrollmentFeedback(id: number, user: SessionUser, input: EnrollmentFeedbackInput): Promise<void> {
  const enrollment = await getEnrollment(id);
  if (enrollment.employee_id !== user.employee_id) throw new ForbiddenError();
  await updateRow('training_enrollments', id, { ...input });
}

/** HR xoa han ban ghi; nhan vien tu huy dang ky (chi khi khoa chua bat dau) */
export async function removeEnrollment(id: number, user: SessionUser): Promise<'deleted' | 'cancelled'> {
  const enrollment = await getEnrollment(id);
  if (can(user.role, 'training', 'manage')) {
    await deleteRow('training_enrollments', id);
    return 'deleted';
  }
  if (enrollment.employee_id !== user.employee_id) throw new ForbiddenError();
  const course = await getCourse(enrollment.course_id);
  if (course.status !== 'planned') throw new ConflictError('Khóa học đã bắt đầu, không thể hủy đăng ký');
  await updateRow('training_enrollments', id, { status: 'cancelled' });
  return 'cancelled';
}
