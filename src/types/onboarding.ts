import type { DateString, DateTimeString, Timestamps } from './common';

export const CHECKLIST_TYPES = ['onboarding', 'offboarding'] as const;
export type ChecklistType = (typeof CHECKLIST_TYPES)[number];
export const CHECKLIST_TYPE_LABELS: Record<ChecklistType, string> = {
  onboarding: 'Tiếp nhận nhân viên mới',
  offboarding: 'Nghỉ việc / bàn giao',
};

export const CHECKLIST_ASSIGNEE_TYPES = ['hr', 'manager', 'employee', 'it', 'accountant'] as const;
export type ChecklistAssigneeType = (typeof CHECKLIST_ASSIGNEE_TYPES)[number];
export const CHECKLIST_ASSIGNEE_LABELS: Record<ChecklistAssigneeType, string> = {
  hr: 'Nhân sự',
  manager: 'Quản lý trực tiếp',
  employee: 'Nhân viên',
  it: 'IT / Quản trị hệ thống',
  accountant: 'Kế toán',
};

export const CHECKLIST_STATUSES = ['in_progress', 'completed'] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];
export const CHECKLIST_STATUS_LABELS: Record<ChecklistStatus, string> = {
  in_progress: 'Đang thực hiện',
  completed: 'Hoàn thành',
};

export const CHECKLIST_ITEM_STATUSES = ['pending', 'done', 'skipped'] as const;
export type ChecklistItemStatus = (typeof CHECKLIST_ITEM_STATUSES)[number];
export const CHECKLIST_ITEM_STATUS_LABELS: Record<ChecklistItemStatus, string> = {
  pending: 'Chưa làm',
  done: 'Đã xong',
  skipped: 'Bỏ qua',
};

/** Ban ghi bang checklist_templates */
export interface ChecklistTemplate extends Timestamps {
  id: number;
  name: string;
  checklist_type: ChecklistType;
  description: string | null;
  is_default: boolean;
  is_active: boolean;
}

export interface ChecklistTemplateWithStats extends ChecklistTemplate {
  item_count: number;
}

/** Ban ghi bang checklist_template_items */
export interface ChecklistTemplateItem {
  id: number;
  template_id: number;
  title: string;
  description: string | null;
  assignee_type: ChecklistAssigneeType;
  /** So ngay so voi ngay moc (ngay vao lam / ngay lam viec cuoi), co the am */
  due_offset_days: number;
  sort_order: number;
}

/** Ban ghi bang employee_checklists */
export interface EmployeeChecklist extends Timestamps {
  id: number;
  employee_id: number;
  template_id: number | null;
  checklist_type: ChecklistType;
  reference_date: DateString;
  status: ChecklistStatus;
  completed_at: DateTimeString | null;
  created_by: number | null;
}

export interface EmployeeChecklistWithStats extends EmployeeChecklist {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  template_name: string | null;
  total_items: number;
  done_items: number;
  overdue_items: number;
}

/** Ban ghi bang employee_checklist_items */
export interface EmployeeChecklistItem {
  id: number;
  checklist_id: number;
  title: string;
  description: string | null;
  assignee_type: ChecklistAssigneeType;
  assignee_user_id: number | null;
  due_date: DateString | null;
  status: ChecklistItemStatus;
  done_by: number | null;
  done_at: DateTimeString | null;
  note: string | null;
  sort_order: number;
}

export interface EmployeeChecklistItemWithNames extends EmployeeChecklistItem {
  assignee_name: string | null;
  done_by_name: string | null;
}

/** Viec duoc giao cho nguoi dung hien tai */
export interface MyChecklistTask extends EmployeeChecklistItem {
  employee_id: number;
  employee_name: string;
  employee_code: string;
  checklist_type: ChecklistType;
}

export const PROBATION_RECOMMENDATIONS = ['pass', 'extend', 'fail'] as const;
export type ProbationRecommendation = (typeof PROBATION_RECOMMENDATIONS)[number];
export const PROBATION_RECOMMENDATION_LABELS: Record<ProbationRecommendation, string> = {
  pass: 'Đạt - ký hợp đồng chính thức',
  extend: 'Gia hạn thử việc',
  fail: 'Không đạt - chấm dứt',
};

export const PROBATION_DECISIONS = ['pending', 'pass', 'extend', 'fail'] as const;
export type ProbationDecision = (typeof PROBATION_DECISIONS)[number];
export const PROBATION_DECISION_LABELS: Record<ProbationDecision, string> = {
  pending: 'Chờ quyết định',
  pass: 'Đạt',
  extend: 'Gia hạn',
  fail: 'Không đạt',
};

export const PROBATION_REVIEW_STATUSES = ['pending_manager', 'pending_hr', 'completed', 'cancelled'] as const;
export type ProbationReviewStatus = (typeof PROBATION_REVIEW_STATUSES)[number];
export const PROBATION_REVIEW_STATUS_LABELS: Record<ProbationReviewStatus, string> = {
  pending_manager: 'Chờ quản lý đánh giá',
  pending_hr: 'Chờ HR quyết định',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
};

/** Tieu chi danh gia thu viec (diem 1-5) */
export const PROBATION_CRITERIA = [
  { key: 'expertise', label: 'Chuyên môn, nghiệp vụ' },
  { key: 'attitude', label: 'Thái độ, tinh thần làm việc' },
  { key: 'integration', label: 'Hội nhập, phối hợp' },
  { key: 'discipline', label: 'Kỷ luật, chấp hành nội quy' },
] as const;
export type ProbationCriterionKey = (typeof PROBATION_CRITERIA)[number]['key'];
export type ProbationCriteriaScores = Partial<Record<ProbationCriterionKey, number>>;

/** Ban ghi bang probation_reviews */
export interface ProbationReview extends Timestamps {
  id: number;
  employee_id: number;
  reviewer_employee_id: number | null;
  probation_end_date: DateString;
  criteria_scores: ProbationCriteriaScores | null;
  strengths: string | null;
  improvements: string | null;
  recommendation: ProbationRecommendation | null;
  extend_until: DateString | null;
  manager_submitted_at: DateTimeString | null;
  hr_decision: ProbationDecision;
  hr_note: string | null;
  decided_by: number | null;
  decided_at: DateTimeString | null;
  status: ProbationReviewStatus;
}

export interface ProbationReviewWithNames extends ProbationReview {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  position_name: string | null;
  hire_date: DateString;
  reviewer_name: string | null;
  decider_name: string | null;
}

/** Nhan vien dang thu viec (cho danh sach) */
export interface ProbationEmployee {
  id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
  manager_name: string | null;
  hire_date: DateString;
  probation_end_date: DateString | null;
  days_left: number | null;
  review_id: number | null;
  review_status: ProbationReviewStatus | null;
}
