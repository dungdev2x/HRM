import type { DateString, Timestamps } from './common';

export const COURSE_TYPES = ['internal', 'external', 'online'] as const;
export type CourseType = (typeof COURSE_TYPES)[number];
export const COURSE_TYPE_LABELS: Record<CourseType, string> = {
  internal: 'Nội bộ',
  external: 'Bên ngoài',
  online: 'Trực tuyến',
};

export const COURSE_STATUSES = ['planned', 'ongoing', 'completed', 'cancelled'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];
export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  planned: 'Kế hoạch',
  ongoing: 'Đang diễn ra',
  completed: 'Đã kết thúc',
  cancelled: 'Đã hủy',
};

/** Ban ghi bang training_courses */
export interface TrainingCourse extends Timestamps {
  id: number;
  code: string;
  title: string;
  description: string | null;
  course_type: CourseType;
  trainer: string | null;
  provider: string | null;
  location: string | null;
  start_date: DateString;
  end_date: DateString;
  duration_hours: number | null;
  cost_per_person: number;
  capacity: number | null;
  is_mandatory: boolean;
  status: CourseStatus;
}

export interface TrainingCourseWithStats extends TrainingCourse {
  enrolled_count: number;
  completed_count: number;
  total_cost: number;
}

export const ENROLLMENT_STATUSES = ['registered', 'attending', 'completed', 'failed', 'cancelled'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];
export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  registered: 'Đã đăng ký',
  attending: 'Đang học',
  completed: 'Hoàn thành',
  failed: 'Không đạt',
  cancelled: 'Hủy',
};

/** Ban ghi bang training_enrollments */
export interface TrainingEnrollment extends Timestamps {
  id: number;
  course_id: number;
  employee_id: number;
  status: EnrollmentStatus;
  score: number | null;
  certificate_url: string | null;
  feedback: string | null;
  feedback_rating: number | null;
}

export interface TrainingEnrollmentWithNames extends TrainingEnrollment {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  course_title: string;
  course_code: string;
}
