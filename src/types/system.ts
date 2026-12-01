import type { DateTimeString, Timestamps } from './common';

export const ANNOUNCEMENT_CATEGORIES = ['general', 'policy', 'event', 'holiday', 'urgent'] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];
export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  general: 'Chung',
  policy: 'Chính sách',
  event: 'Sự kiện',
  holiday: 'Nghỉ lễ',
  urgent: 'Khẩn cấp',
};

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Thấp',
  normal: 'Bình thường',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

/** Ban ghi bang announcements */
export interface Announcement extends Timestamps {
  id: number;
  title: string;
  content: string;
  category: AnnouncementCategory;
  priority: Priority;
  department_id: number | null;
  is_pinned: boolean;
  published_at: DateTimeString | null;
  expires_at: DateTimeString | null;
  created_by: number | null;
}

export interface AnnouncementWithNames extends Announcement {
  department_name: string | null;
  creator_name: string | null;
}

export const NOTIFICATION_TYPES = ['info', 'success', 'warning', 'approval'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Ban ghi bang notifications */
export interface Notification {
  id: number;
  user_id: number;
  title: string;
  message: string | null;
  link: string | null;
  notification_type: NotificationType;
  is_read: boolean;
  read_at: DateTimeString | null;
  created_at: DateTimeString;
}

/** Ban ghi bang audit_logs */
export interface AuditLog {
  id: number;
  user_id: number | null;
  action: string;
  entity: string;
  entity_id: number | null;
  description: string | null;
  changes: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: DateTimeString;
}

export interface AuditLogWithUser extends AuditLog {
  user_name: string | null;
  user_email: string | null;
}

export const SETTING_VALUE_TYPES = ['string', 'number', 'boolean', 'json'] as const;
export type SettingValueType = (typeof SETTING_VALUE_TYPES)[number];

/** Ban ghi bang system_settings */
export interface SystemSetting extends Timestamps {
  setting_key: string;
  setting_value: string;
  value_type: SettingValueType;
  group_name: string;
  label: string;
  description: string | null;
}

/** Du lieu tong quan cho trang dashboard */
export interface DashboardStats {
  total_employees: number;
  active_employees: number;
  probation_employees: number;
  new_hires_this_month: number;
  resigned_this_month: number;
  total_departments: number;
  present_today: number;
  late_today: number;
  on_leave_today: number;
  pending_leave_requests: number;
  pending_overtime_requests: number;
  pending_expense_claims: number;
  pending_salary_advances: number;
  last_payroll_total: number | null;
  last_payroll_code: string | null;
  open_job_postings: number;
  active_candidates: number;
  headcount_by_department: { department_name: string; total: number }[];
  gender_ratio: { gender: string; total: number }[];
  upcoming_birthdays: { id: number; full_name: string; date_of_birth: string; department_name: string | null }[];
  expiring_contracts: { id: number; contract_no: string; employee_name: string; end_date: string }[];
  recent_announcements: { id: number; title: string; published_at: string | null; priority: string }[];
}
