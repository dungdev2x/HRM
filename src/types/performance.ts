import type { DateString, DateTimeString, Timestamps } from './common';

export const REVIEW_CYCLE_TYPES = ['monthly', 'quarterly', 'half_year', 'yearly', 'probation'] as const;
export type ReviewCycleType = (typeof REVIEW_CYCLE_TYPES)[number];
export const REVIEW_CYCLE_TYPE_LABELS: Record<ReviewCycleType, string> = {
  monthly: 'Hàng tháng',
  quarterly: 'Hàng quý',
  half_year: '6 tháng',
  yearly: 'Hàng năm',
  probation: 'Kết thúc thử việc',
};

export const REVIEW_CYCLE_STATUSES = ['planned', 'in_progress', 'completed'] as const;
export type ReviewCycleStatus = (typeof REVIEW_CYCLE_STATUSES)[number];
export const REVIEW_CYCLE_STATUS_LABELS: Record<ReviewCycleStatus, string> = {
  planned: 'Kế hoạch',
  in_progress: 'Đang đánh giá',
  completed: 'Hoàn thành',
};

/** Ban ghi bang review_cycles (ky danh gia) */
export interface ReviewCycle extends Timestamps {
  id: number;
  name: string;
  cycle_type: ReviewCycleType;
  start_date: DateString;
  end_date: DateString;
  status: ReviewCycleStatus;
  description: string | null;
}

export interface ReviewCycleWithStats extends ReviewCycle {
  review_count: number;
  completed_count: number;
  average_score: number | null;
}

export const GOAL_STATUSES = ['not_started', 'in_progress', 'completed', 'cancelled'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  not_started: 'Chưa bắt đầu',
  in_progress: 'Đang thực hiện',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
};

/** Ban ghi bang performance_goals (muc tieu / KPI) */
export interface PerformanceGoal extends Timestamps {
  id: number;
  review_cycle_id: number;
  employee_id: number;
  title: string;
  description: string | null;
  unit: string | null;
  target_value: number | null;
  actual_value: number | null;
  weight: number;
  progress: number;
  status: GoalStatus;
  due_date: DateString | null;
}

export interface PerformanceGoalWithNames extends PerformanceGoal {
  employee_code: string;
  employee_name: string;
  cycle_name: string;
}

export const PERFORMANCE_RATINGS = ['A', 'B', 'C', 'D', 'E'] as const;
export type PerformanceRating = (typeof PERFORMANCE_RATINGS)[number];
export const PERFORMANCE_RATING_LABELS: Record<PerformanceRating, string> = {
  A: 'A - Xuất sắc',
  B: 'B - Tốt',
  C: 'C - Đạt yêu cầu',
  D: 'D - Cần cải thiện',
  E: 'E - Không đạt',
};

export const REVIEW_STATUSES = ['draft', 'self_assessed', 'manager_reviewed', 'completed'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  draft: 'Nháp',
  self_assessed: 'Đã tự đánh giá',
  manager_reviewed: 'Quản lý đã đánh giá',
  completed: 'Hoàn thành',
};

/** Ban ghi bang performance_reviews (phieu danh gia) */
export interface PerformanceReview extends Timestamps {
  id: number;
  review_cycle_id: number;
  employee_id: number;
  reviewer_id: number | null;
  self_score: number | null;
  manager_score: number | null;
  final_score: number | null;
  rating: PerformanceRating | null;
  strengths: string | null;
  improvements: string | null;
  employee_comment: string | null;
  manager_comment: string | null;
  status: ReviewStatus;
  completed_at: DateTimeString | null;
}

export interface PerformanceReviewWithNames extends PerformanceReview {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  reviewer_name: string | null;
  cycle_name: string;
}
