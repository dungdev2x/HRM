import { z } from 'zod';
import { optionalDate, optionalId, optionalString, requiredDate, requiredId, requiredString } from '@/lib/validation';
import { GOAL_STATUSES, REVIEW_CYCLE_STATUSES, REVIEW_CYCLE_TYPES } from '@/types';
import { nullableNumber } from './nullable-number';

const optionalValue = () => nullableNumber(z.number({ error: 'Giá trị không hợp lệ' }).min(-1e13).max(1e13));

export const reviewCycleSchema = z
  .object({
    name: requiredString('Tên kỳ đánh giá', 150),
    cycle_type: z.enum(REVIEW_CYCLE_TYPES, { error: 'Loại kỳ không hợp lệ' }).default('quarterly'),
    start_date: requiredDate('Ngày bắt đầu'),
    end_date: requiredDate('Ngày kết thúc'),
    status: z.enum(REVIEW_CYCLE_STATUSES, { error: 'Trạng thái không hợp lệ' }).default('planned'),
    description: optionalString(500),
  })
  .refine((d) => d.start_date <= d.end_date, { message: 'Ngày kết thúc phải sau ngày bắt đầu', path: ['end_date'] });
export type ReviewCycleInput = z.infer<typeof reviewCycleSchema>;

export const performanceGoalSchema = z.object({
  review_cycle_id: requiredId('Kỳ đánh giá'),
  employee_id: requiredId('Nhân viên'),
  title: requiredString('Tên mục tiêu', 255),
  description: optionalString(5000),
  unit: optionalString(30),
  target_value: optionalValue(),
  actual_value: optionalValue(),
  weight: z.coerce.number({ error: 'Trọng số phải là số' }).min(0, 'Trọng số từ 0-100').max(100, 'Trọng số từ 0-100').default(0),
  progress: z.coerce.number({ error: 'Tiến độ phải là số' }).int().min(0, 'Tiến độ từ 0-100').max(100, 'Tiến độ từ 0-100').default(0),
  status: z.enum(GOAL_STATUSES, { error: 'Trạng thái không hợp lệ' }).default('not_started'),
  due_date: optionalDate(),
});
export type PerformanceGoalInput = z.infer<typeof performanceGoalSchema>;

/** Nhan vien chi cap nhat tien do muc tieu cua minh */
export const goalProgressSchema = z.object({
  actual_value: optionalValue(),
  progress: z.coerce.number({ error: 'Tiến độ phải là số' }).int().min(0, 'Tiến độ từ 0-100').max(100, 'Tiến độ từ 0-100'),
  status: z.enum(GOAL_STATUSES, { error: 'Trạng thái không hợp lệ' }),
});
export type GoalProgressInput = z.infer<typeof goalProgressSchema>;

export const selfAssessmentSchema = z.object({
  self_score: z.coerce.number({ error: 'Điểm phải là số' }).min(0, 'Điểm từ 0-100').max(100, 'Điểm từ 0-100'),
  employee_comment: optionalString(5000),
});
export type SelfAssessmentInput = z.infer<typeof selfAssessmentSchema>;

export const managerReviewSchema = z.object({
  manager_score: z.coerce.number({ error: 'Điểm phải là số' }).min(0, 'Điểm từ 0-100').max(100, 'Điểm từ 0-100'),
  strengths: optionalString(5000),
  improvements: optionalString(5000),
  manager_comment: optionalString(5000),
});
export type ManagerReviewInput = z.infer<typeof managerReviewSchema>;

export const reviewerAssignSchema = z.object({
  reviewer_id: optionalId(),
});
export type ReviewerAssignInput = z.infer<typeof reviewerAssignSchema>;
