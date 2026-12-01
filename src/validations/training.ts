import { z } from 'zod';
import { bool, money, optionalString, requiredDate, requiredId, requiredString } from '@/lib/validation';
import { COURSE_STATUSES, COURSE_TYPES, ENROLLMENT_STATUSES } from '@/types';
import { nullableNumber } from './nullable-number';

const nullableInt = (min: number, max: number, msg: string) =>
  nullableNumber(z.number({ error: msg }).int(msg).min(min, msg).max(max, msg));

const nullableDecimal = (min: number, max: number, msg: string) => nullableNumber(z.number({ error: msg }).min(min, msg).max(max, msg));

export const trainingCourseSchema = z
  .object({
    code: requiredString('Mã khóa học', 30).transform((v) => v.toUpperCase()),
    title: requiredString('Tên khóa học', 255),
    description: optionalString(10000),
    course_type: z.enum(COURSE_TYPES, { error: 'Hình thức không hợp lệ' }).default('internal'),
    trainer: optionalString(150),
    provider: optionalString(150),
    location: optionalString(255),
    start_date: requiredDate('Ngày bắt đầu'),
    end_date: requiredDate('Ngày kết thúc'),
    duration_hours: nullableDecimal(0, 10000, 'Số giờ không hợp lệ'),
    cost_per_person: money('Chi phí / người').default(0),
    capacity: nullableInt(1, 10000, 'Sức chứa không hợp lệ'),
    is_mandatory: bool(),
    status: z.enum(COURSE_STATUSES, { error: 'Trạng thái không hợp lệ' }).default('planned'),
  })
  .refine((d) => d.start_date <= d.end_date, { message: 'Ngày kết thúc phải sau ngày bắt đầu', path: ['end_date'] });
export type TrainingCourseInput = z.infer<typeof trainingCourseSchema>;

export const enrollmentCreateSchema = z.object({
  employee_id: requiredId('Nhân viên'),
});
export type EnrollmentCreateInput = z.infer<typeof enrollmentCreateSchema>;

export const enrollmentUpdateSchema = z.object({
  status: z.enum(ENROLLMENT_STATUSES, { error: 'Trạng thái không hợp lệ' }),
  score: nullableDecimal(0, 100, 'Điểm từ 0-100'),
  certificate_url: optionalString(500),
  feedback: optionalString(5000),
  feedback_rating: nullableInt(1, 5, 'Đánh giá từ 1-5'),
});
export type EnrollmentUpdateInput = z.infer<typeof enrollmentUpdateSchema>;

/** Hoc vien tu gui phan hoi khoa hoc */
export const enrollmentFeedbackSchema = z.object({
  feedback: optionalString(5000),
  feedback_rating: nullableInt(1, 5, 'Đánh giá từ 1-5'),
});
export type EnrollmentFeedbackInput = z.infer<typeof enrollmentFeedbackSchema>;
