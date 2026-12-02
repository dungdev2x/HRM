import type { ApprovalFacts, ApprovalMode, EscalationAction, RouteEntry, WorkflowGraph } from '@/lib/approval-graph/types';
import type { DateString, DateTimeString, Timestamps } from './common';

/** Cac loai don di qua luong phe duyet */
export const APPROVAL_REQUEST_TYPES = [
  'leave',
  'overtime',
  'attendance_adjustment',
  'expense_claim',
  'salary_advance',
  'resignation',
  'business_trip',
  'profile_change',
  'probation_review',
] as const;
export type ApprovalRequestType = (typeof APPROVAL_REQUEST_TYPES)[number];
export const APPROVAL_REQUEST_TYPE_LABELS: Record<ApprovalRequestType, string> = {
  leave: 'Nghỉ phép',
  overtime: 'Làm thêm giờ',
  attendance_adjustment: 'Giải trình chấm công',
  expense_claim: 'Đề nghị thanh toán',
  salary_advance: 'Tạm ứng lương',
  resignation: 'Nghỉ việc',
  business_trip: 'Công tác',
  profile_change: 'Cập nhật hồ sơ',
  probation_review: 'Đánh giá thử việc',
};

export const APPROVER_TYPES = ['direct_manager', 'department_head', 'role', 'position', 'specific_user'] as const;
export type ApproverType = (typeof APPROVER_TYPES)[number];
export const APPROVER_TYPE_LABELS: Record<ApproverType, string> = {
  direct_manager: 'Quản lý trực tiếp',
  department_head: 'Trưởng phòng ban',
  role: 'Theo vai trò',
  position: 'Theo chức vụ',
  specific_user: 'Người dùng cụ thể',
};

export const APPROVAL_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type ApprovalRequestStatus = (typeof APPROVAL_REQUEST_STATUSES)[number];

/** 'escalated' = nhat ky xu ly qua han SLA (khong phai quyet dinh) */
export const APPROVAL_ACTIONS = ['approved', 'rejected', 'skipped', 'escalated'] as const;
export type ApprovalActionType = (typeof APPROVAL_ACTIONS)[number];
export const APPROVAL_ACTION_LABELS: Record<ApprovalActionType, string> = {
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  skipped: 'Bỏ qua',
  escalated: 'Quá hạn xử lý',
};

/** Ban ghi bang approval_workflows */
export interface ApprovalWorkflow extends Timestamps {
  id: number;
  request_type: ApprovalRequestType;
  name: string;
  description: string | null;
  /** Ap dung khi so ngay cua don >= nguong (vd nghi phep dai ngay) */
  condition_min_days: number | null;
  /** Ap dung khi so tien cua don >= nguong (vd de nghi thanh toan lon) */
  condition_min_amount: number | null;
  is_active: boolean;
  /** Uu tien khi nhieu luong cung khop (lon hon = uu tien) */
  priority: number;
  /** So do luong duyet (nut + canh); NULL = luong tuyen tinh cu (dung approval_workflow_steps) */
  graph: WorkflowGraph | null;
}

/** Ban ghi bang approval_workflow_steps */
export interface ApprovalWorkflowStep {
  id: number;
  workflow_id: number;
  step_order: number;
  name: string;
  approver_type: ApproverType;
  role_code: string | null;
  user_id: number | null;
  /** Bo qua buoc khi nguoi duyet chinh la nguoi gui don hoac khong xac dinh duoc nguoi duyet */
  allow_self_skip: boolean;
  /** Cac cot bo sung tu migration 050 (ban phan chieu tu so do) */
  node_id?: string | null;
  position_id?: number | null;
  approval_mode?: ApprovalMode;
  sla_hours?: number | null;
  escalation_action?: EscalationAction;
}

export interface ApprovalWorkflowStepWithNames extends ApprovalWorkflowStep {
  role_name: string | null;
  user_name: string | null;
}

export interface ApprovalWorkflowWithSteps extends ApprovalWorkflow {
  steps: ApprovalWorkflowStepWithNames[];
}

/** Ban sao cac buoc luu kem moi don (de sua luong khong anh huong don dang chay) */
export interface ApprovalStepSnapshot {
  step_order: number;
  name: string;
  approver_type: ApproverType;
  role_code: string | null;
  user_id: number | null;
  allow_self_skip: boolean;
  /** Tu so do (migration 050); don cu khong co -> mac dinh 'any', khong SLA */
  node_id?: string | null;
  position_id?: number | null;
  approval_mode?: ApprovalMode;
  sla_hours?: number | null;
  escalation_action?: EscalationAction;
}

/** Ban ghi bang approval_requests (1 don = 1 tien trinh duyet) */
export interface ApprovalRequestRecord {
  id: number;
  request_type: ApprovalRequestType;
  request_id: number;
  workflow_id: number | null;
  workflow_name: string | null;
  steps_snapshot: ApprovalStepSnapshot[];
  current_step: number;
  total_steps: number;
  status: ApprovalRequestStatus;
  requester_employee_id: number;
  submitted_at: DateTimeString;
  completed_at: DateTimeString | null;
  /** Duong di thuc te qua so do (migration 050); NULL voi don cu */
  route_snapshot?: RouteEntry[] | null;
  /** Du lieu don dung de xet dieu kien luc gui */
  facts_snapshot?: ApprovalFacts | null;
  step_started_at?: DateTimeString | null;
  sla_due_at?: DateTimeString | null;
  escalated_at?: DateTimeString | null;
}

/** Ban ghi bang approval_actions */
export interface ApprovalAction {
  id: number;
  approval_request_id: number;
  step_order: number;
  approver_user_id: number | null;
  acted_by_user_id: number | null;
  action: ApprovalActionType;
  comment: string | null;
  acted_at: DateTimeString;
}

/** Ban ghi bang approval_delegations (uy quyen duyet khi vang mat) */
export interface ApprovalDelegation extends Timestamps {
  id: number;
  from_user_id: number;
  to_user_id: number;
  start_date: DateString;
  end_date: DateString;
  /** NULL = moi loai don */
  request_types: ApprovalRequestType[] | null;
  reason: string | null;
  is_active: boolean;
  created_by: number | null;
}

export interface ApprovalDelegationWithNames extends ApprovalDelegation {
  from_user_name: string;
  to_user_name: string;
}

/** Trang thai 1 buoc tren dong thoi gian duyet */
export type TrailStepStatus = 'approved' | 'rejected' | 'skipped' | 'current' | 'waiting' | 'cancelled';

export interface ApprovalTrailStep {
  step_order: number;
  name: string;
  status: TrailStepStatus;
  /** Nguoi co quyen duyet o buoc nay */
  approver_names: string[];
  acted_by_name: string | null;
  /** Ten nguoi uy quyen neu duyet thay */
  on_behalf_of_name: string | null;
  comment: string | null;
  acted_at: DateTimeString | null;
  /** Che do duyet cua buoc ('all' = tat ca nguoi duyet phai dong y) */
  approval_mode?: ApprovalMode;
  /** Ten nhung nguoi da dong y o buoc (huu ich voi che do 'all') */
  approved_names?: string[];
  /** Nhat ky qua han SLA o buoc nay */
  escalation_notes?: string[];
}

export interface ApprovalTrail {
  request: ApprovalRequestRecord | null;
  steps: ApprovalTrailStep[];
  /** Duong di qua so do (bat dau -> dieu kien -> ... -> ket thuc) */
  route?: RouteEntry[];
}

/** Tom tat tien trinh de hien trong danh sach */
export interface ApprovalProgress {
  status: ApprovalRequestStatus;
  current_step: number;
  total_steps: number;
  step_name: string | null;
  /** Che do 'all': so nguoi da duyet / tong so nguoi duyet cua buoc hien tai */
  approved_count?: number;
  approver_count?: number;
  approval_mode?: ApprovalMode;
}

/** 1 dong trong Hop duyet */
export interface ApprovalInboxItem {
  approval_request_id: number;
  request_type: ApprovalRequestType;
  request_id: number;
  title: string;
  employee_name: string;
  employee_code: string;
  department_name: string | null;
  summary: string;
  amount: number | null;
  start_date: DateString | null;
  end_date: DateString | null;
  submitted_at: DateTimeString;
  current_step: number;
  total_steps: number;
  step_name: string;
  link: string;
  /** Ten nguoi da uy quyen cho minh (neu duyet thay) */
  delegated_from: string | null;
}

/** Ket qua quyet dinh 1 buoc */
export interface ApprovalDecisionResult {
  /** true = don da ket thuc (duyet het hoac bi tu choi) */
  final: boolean;
  status: ApprovalRequestStatus;
  current_step: number;
  total_steps: number;
  next_step_name: string | null;
}

/** Thuoc tinh de chon luong phu hop */
export interface ApprovalAttributes {
  days?: number | null;
  amount?: number | null;
}
