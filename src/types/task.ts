import type { DateString, DateTimeString } from './common';

/** Trang thai cong viec = 4 cot kanban */
export const TASK_STATUSES = ['todo', 'in_progress', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Chưa thực hiện',
  in_progress: 'Đang thực hiện',
  review: 'Nghiệm thu',
  done: 'Hoàn thành',
};

/** Mau cot / nhan trang thai (mau co dinh, giong nhau o che do sang / toi) */
export const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  todo: '#94a3b8',
  in_progress: '#3b82f6',
  review: '#f59e0b',
  done: '#10b981',
};

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export const TASK_PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: '#94a3b8',
  medium: '#3b82f6',
  high: '#f97316',
  urgent: '#ef4444',
};

/** Ban ghi bang tasks */
export interface Task {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: number | null;
  reporter_id: number | null;
  created_by: number | null;
  start_date: DateString | null;
  due_date: DateString | null;
  progress: number;
  sort_order: number;
  completed_at: DateTimeString | null;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

/** Cong viec kem ten nguoi thuc hien / giao viec va so lieu tom tat (danh sach, kanban) */
export interface TaskWithRelations extends Task {
  assignee_name: string | null;
  assignee_code: string | null;
  assignee_avatar: string | null;
  department_name: string | null;
  reporter_name: string | null;
  checklist_total: number;
  checklist_done: number;
  comment_count: number;
}

export interface TaskChecklistItem {
  id: number;
  task_id: number;
  content: string;
  is_done: boolean;
  sort_order: number;
}

export interface TaskComment {
  id: number;
  task_id: number;
  user_id: number | null;
  user_name: string | null;
  content: string;
  created_at: DateTimeString;
}

export interface TaskActivity {
  id: number;
  task_id: number;
  user_id: number | null;
  user_name: string | null;
  action: string;
  detail: string | null;
  created_at: DateTimeString;
}

/** Quyen cua nguoi dang xem tren 1 cong viec */
export interface TaskPermissions {
  /** Sua noi dung, giao lai, doi han */
  can_edit: boolean;
  can_delete: boolean;
  /** Keo tha giua cac cot / cap nhat tien do, checklist */
  can_change_status: boolean;
  /** Nghiem thu: chuyen sang "Hoan thanh" (nguoi giao viec, truong phong, quan tri) */
  can_accept: boolean;
}

/** Chi tiet cong viec */
export interface TaskDetail extends TaskWithRelations {
  checklist: TaskChecklistItem[];
  comments: TaskComment[];
  activities: TaskActivity[];
  permissions: TaskPermissions;
}

/** Cong viec tren bang kanban kem quyen keo tha */
export interface TaskCard extends TaskWithRelations {
  can_change_status: boolean;
  can_accept: boolean;
}
