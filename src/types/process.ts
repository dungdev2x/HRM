import type { ProcessGraph } from '@/lib/process-graph/types';
import type { DateString, DateTimeString } from './common';

/* ------------------------------------------------------------------ */
/* Danh muc & nhan                                                     */
/* ------------------------------------------------------------------ */

/** Nhom quy trinh */
export const PROCESS_CATEGORIES = ['hr', 'admin', 'finance', 'it', 'other'] as const;
export type ProcessCategory = (typeof PROCESS_CATEGORIES)[number];

export const PROCESS_CATEGORY_LABELS: Record<ProcessCategory, string> = {
  hr: 'Nhân sự',
  admin: 'Hành chính',
  finance: 'Tài chính',
  it: 'Công nghệ thông tin',
  other: 'Khác',
};

/** Mau mac dinh theo nhom (dung khi mau quy trinh khong chon mau rieng) */
export const PROCESS_CATEGORY_COLORS: Record<ProcessCategory, string> = {
  hr: '#6366f1',
  admin: '#0ea5e9',
  finance: '#10b981',
  it: '#f59e0b',
  other: '#64748b',
};

/** Loai buoc: viec can lam / phe duyet (duyet - tu choi) */
export const PROCESS_STEP_TYPES = ['task', 'approval'] as const;
export type ProcessStepType = (typeof PROCESS_STEP_TYPES)[number];

export const PROCESS_STEP_TYPE_LABELS: Record<ProcessStepType, string> = {
  task: 'Việc cần làm',
  approval: 'Phê duyệt',
};

/** Cach xac dinh nguoi phu trach buoc */
export const PROCESS_ASSIGNEE_TYPES = ['role', 'user', 'requester', 'subject_manager', 'department_head'] as const;
export type ProcessAssigneeType = (typeof PROCESS_ASSIGNEE_TYPES)[number];

export const PROCESS_ASSIGNEE_TYPE_LABELS: Record<ProcessAssigneeType, string> = {
  role: 'Theo vai trò',
  user: 'Người dùng cụ thể',
  requester: 'Người khởi tạo',
  subject_manager: 'Quản lý trực tiếp',
  department_head: 'Trưởng phòng',
};

/** Giai thich ngan cho tung cach phan cong (hien trong trinh soan thao) */
export const PROCESS_ASSIGNEE_TYPE_HINTS: Record<ProcessAssigneeType, string> = {
  role: 'Mọi người dùng có vai trò này đều xử lý được bước',
  user: 'Chỉ định một người dùng cố định',
  requester: 'Người khởi tạo phiếu quy trình',
  subject_manager: 'Quản lý trực tiếp của nhân viên liên quan (không có thì của người khởi tạo)',
  department_head: 'Trưởng phòng của nhân viên liên quan (không có thì của người khởi tạo)',
};

export const PROCESS_INSTANCE_STATUSES = ['in_progress', 'completed', 'rejected', 'cancelled'] as const;
export type ProcessInstanceStatus = (typeof PROCESS_INSTANCE_STATUSES)[number];

export const PROCESS_INSTANCE_STATUS_LABELS: Record<ProcessInstanceStatus, string> = {
  in_progress: 'Đang thực hiện',
  completed: 'Hoàn thành',
  rejected: 'Bị từ chối',
  cancelled: 'Đã hủy',
};

export const PROCESS_STEP_STATUSES = ['pending', 'in_progress', 'done', 'skipped', 'rejected'] as const;
export type ProcessStepStatus = (typeof PROCESS_STEP_STATUSES)[number];

export const PROCESS_STEP_STATUS_LABELS: Record<ProcessStepStatus, string> = {
  pending: 'Chờ đến lượt',
  in_progress: 'Đang xử lý',
  done: 'Hoàn thành',
  skipped: 'Bỏ qua',
  rejected: 'Từ chối',
};

/** Thao tac tren buoc dang xu ly */
export const PROCESS_STEP_ACTIONS = ['complete', 'skip', 'approve', 'reject'] as const;
export type ProcessStepAction = (typeof PROCESS_STEP_ACTIONS)[number];

/* ------------------------------------------------------------------ */
/* Mau quy trinh                                                       */
/* ------------------------------------------------------------------ */

export interface ProcessTemplate {
  id: number;
  code: string;
  name: string;
  category: ProcessCategory;
  description: string | null;
  color: string | null;
  is_active: boolean;
  /** So do quy trinh (NULL = mau cu chua co so do) */
  graph: ProcessGraph | null;
  created_by: number | null;
  updated_by: number | null;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface ProcessTemplateStep {
  id: number;
  template_id: number;
  node_id: string | null;
  sort_order: number;
  name: string;
  description: string | null;
  checklist: string | null;
  step_type: ProcessStepType;
  assignee_type: ProcessAssigneeType;
  assignee_role: string | null;
  assignee_user_id: number | null;
  duration_days: number;
  is_required: boolean;
}

/** Buoc kem ten vai tro / nguoi dung de hien thi */
export interface ProcessTemplateStepWithNames extends ProcessTemplateStep {
  role_name: string | null;
  user_name: string | null;
}

/** Mau quy trinh kem danh sach buoc va so lieu tom tat */
export interface ProcessTemplateWithSteps extends ProcessTemplate {
  steps: ProcessTemplateStepWithNames[];
  instance_count: number;
  running_count: number;
  created_by_name: string | null;
  /** Tong thoi han theo duong chinh (ngay) */
  main_days: number;
  /** Co nhanh tu choi (lam lai / ket thuc rieng) */
  has_branches: boolean;
}

/* ------------------------------------------------------------------ */
/* Phieu thuc hien quy trinh                                           */
/* ------------------------------------------------------------------ */

export interface ProcessInstance {
  id: number;
  template_id: number | null;
  template_name: string;
  category: ProcessCategory;
  color: string | null;
  title: string;
  subject_employee_id: number | null;
  requester_id: number | null;
  note: string | null;
  status: ProcessInstanceStatus;
  current_step_order: number | null;
  /** So buoc tren duong chinh cua so do (tinh tien do) */
  planned_steps: number;
  /** Nut ket thuc da toi (NULL khi chua ket thuc / bi tu choi khong qua nut ket thuc) */
  end_node_id: string | null;
  started_at: DateTimeString;
  due_date: DateString | null;
  completed_at: DateTimeString | null;
  cancelled_at: DateTimeString | null;
  cancel_reason: string | null;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

/** Phieu kem ten / buoc hien tai / tien do (danh sach) */
export interface ProcessInstanceListItem extends ProcessInstance {
  requester_name: string | null;
  subject_name: string | null;
  subject_code: string | null;
  total_steps: number;
  finished_steps: number;
  current_step_name: string | null;
  current_step_due: DateString | null;
  current_assignee_name: string | null;
  current_assignee_avatar: string | null;
  current_assignee_role: string | null;
  current_role_name: string | null;
}

export interface ProcessInstanceStep {
  id: number;
  instance_id: number;
  /** Thu tu kich hoat (1 nut co the kich hoat nhieu lan khi lam lai) */
  sort_order: number;
  node_id: string | null;
  name: string;
  description: string | null;
  checklist: string | null;
  step_type: ProcessStepType;
  assignee_type: ProcessAssigneeType;
  assignee_role: string | null;
  assignee_user_id: number | null;
  duration_days: number;
  is_required: boolean;
  due_date: DateString | null;
  status: ProcessStepStatus;
  started_at: DateTimeString | null;
  completed_by: number | null;
  completed_at: DateTimeString | null;
  note: string | null;
}

export interface ProcessInstanceStepWithNames extends ProcessInstanceStep {
  assignee_name: string | null;
  assignee_avatar: string | null;
  role_name: string | null;
  completed_by_name: string | null;
}

/** Quyen cua nguoi xem tren 1 phieu */
export interface ProcessInstancePermissions {
  /** Xu ly buoc hien tai (nguoi phu trach / thanh vien vai tro / quan tri quy trinh) */
  can_act: boolean;
  can_cancel: boolean;
  can_delete: boolean;
}

export interface ProcessInstanceDetail extends ProcessInstanceListItem {
  subject_department: string | null;
  steps: ProcessInstanceStepWithNames[];
  /** Ban chup so do luc khoi tao phieu */
  graph: ProcessGraph | null;
  permissions: ProcessInstancePermissions;
}

/** Tien do (%) = so buoc (nut) da xong hoac bo qua / so buoc tren duong chinh */
export function processProgress(finished: number, total: number): number {
  return total > 0 ? Math.round((Number(finished) / Number(total)) * 100) : 0;
}
