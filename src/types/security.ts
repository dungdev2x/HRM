import type { DateTimeString } from './common';
import type { PasswordPolicy } from '../lib/password-policy';

/** Chinh sach bao mat doc tu system_settings (nhom security) */
export interface SecurityPolicy {
  maxLoginAttempts: number;
  lockoutMinutes: number;
  password: PasswordPolicy;
  /** Ma vai tro bat buoc bat 2FA */
  require2faRoles: string[];
  sessionHours: number;
}

/** Trang thai xac thuc cua user (cache ngan han de kiem tra moi request) */
export interface UserAuthState {
  id: number;
  role: string;
  is_active: boolean;
  session_version: number;
  two_factor_enabled: boolean;
}

/** Thong tin bao mat hien tren trang ho so / quan tri */
export interface UserSecurityInfo {
  two_factor_enabled: boolean;
  recovery_codes_left: number;
  failed_login_count: number;
  locked_until: DateTimeString | null;
  is_locked: boolean;
  password_changed_at: DateTimeString | null;
  last_login_at: DateTimeString | null;
  email_notifications: boolean;
}

/** Ket qua bat dau thiet lap 2FA */
export interface TwoFactorSetup {
  secret: string;
  otpauth_url: string;
  qr_data_url: string;
}

export const JOB_SCHEDULES = ['every_5_minutes', 'hourly', 'daily_0100', 'daily_0700', 'monthly_first_day', 'yearly_jan_1'] as const;
export type JobSchedule = (typeof JOB_SCHEDULES)[number];
export const JOB_SCHEDULE_LABELS: Record<JobSchedule, string> = {
  every_5_minutes: 'Mỗi 5 phút',
  hourly: 'Mỗi giờ',
  daily_0100: 'Hằng ngày lúc 01:00',
  daily_0700: 'Hằng ngày lúc 07:00',
  monthly_first_day: 'Ngày 1 hằng tháng (01:00)',
  yearly_jan_1: 'Ngày 1/1 hằng năm (01:00)',
};

export type JobRunStatus = 'running' | 'success' | 'failed' | 'skipped';
export const JOB_RUN_STATUS_LABELS: Record<JobRunStatus, string> = {
  running: 'Đang chạy',
  success: 'Thành công',
  failed: 'Lỗi',
  skipped: 'Bỏ qua',
};
export type JobTrigger = 'schedule' | 'manual' | 'baseline';
export const JOB_TRIGGER_LABELS: Record<JobTrigger, string> = {
  schedule: 'Theo lịch',
  manual: 'Chạy tay',
  baseline: 'Khởi tạo lịch',
};

/** Ban ghi bang scheduled_job_runs */
export interface JobRunRecord {
  id: number;
  job_key: string;
  trigger_type: JobTrigger;
  triggered_by: number | null;
  status: JobRunStatus;
  items_processed: number;
  message: string | null;
  started_at: DateTimeString;
  finished_at: DateTimeString | null;
}

export interface JobRunWithUser extends JobRunRecord {
  triggered_by_name: string | null;
}

/** Thong tin 1 tac vu tren trang quan tri */
export interface JobOverview {
  key: string;
  name: string;
  description: string;
  schedule: JobSchedule;
  last_run: JobRunRecord | null;
}

export const EMAIL_STATUSES = ['pending', 'sent', 'failed', 'skipped'] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export const EMAIL_STATUS_LABELS: Record<EmailStatus, string> = {
  pending: 'Đang chờ',
  sent: 'Đã gửi',
  failed: 'Lỗi',
  skipped: 'Chưa gửi (thiếu SMTP)',
};

/** Mau badge trang thai email */
export const EMAIL_STATUS_TONES_DEFAULT: Record<EmailStatus, 'yellow' | 'green' | 'red' | 'orange'> = {
  pending: 'yellow',
  sent: 'green',
  failed: 'red',
  skipped: 'orange',
};

/** Loai email (cot category cua email_outbox) */
export const EMAIL_CATEGORY_LABELS: Record<string, string> = {
  general: 'Chung',
  notification: 'Thông báo',
  password_reset: 'Đặt lại mật khẩu',
  payslip: 'Phiếu lương',
};

export function emailCategoryLabel(category: string): string {
  return EMAIL_CATEGORY_LABELS[category] ?? category;
}
