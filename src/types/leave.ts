import type { ApprovalStatus, DateString, DateTimeString, Timestamps, TimeString } from './common';

/** Ban ghi bang leave_types */
export interface LeaveType extends Timestamps {
  id: number;
  code: string;
  name: string;
  days_per_year: number;
  is_paid: boolean;
  requires_attachment: boolean;
  allow_carry_over: boolean;
  max_carry_over_days: number;
  color: string | null;
  description: string | null;
  is_active: boolean;
}

/** Ban ghi bang leave_balances (quy phep theo nam) */
export interface LeaveBalance extends Timestamps {
  id: number;
  employee_id: number;
  leave_type_id: number;
  year: number;
  entitled_days: number;
  carried_over_days: number;
  adjustment_days: number;
  used_days: number;
}

export interface LeaveBalanceWithNames extends LeaveBalance {
  employee_code: string;
  employee_name: string;
  leave_type_name: string;
  /** = entitled + carried_over + adjustment - used */
  remaining_days: number;
}

export const LEAVE_SESSIONS = ['full', 'morning', 'afternoon'] as const;
export type LeaveSession = (typeof LEAVE_SESSIONS)[number];
export const LEAVE_SESSION_LABELS: Record<LeaveSession, string> = {
  full: 'Cả ngày',
  morning: 'Buổi sáng',
  afternoon: 'Buổi chiều',
};

/** Ban ghi bang leave_requests */
export interface LeaveRequest extends Timestamps {
  id: number;
  employee_id: number;
  leave_type_id: number;
  start_date: DateString;
  end_date: DateString;
  start_session: LeaveSession;
  end_session: LeaveSession;
  total_days: number;
  reason: string;
  attachment_url: string | null;
  handover_to: number | null;
  status: ApprovalStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
}

export interface LeaveRequestWithNames extends LeaveRequest {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  leave_type_name: string;
  handover_name: string | null;
  approver_name: string | null;
}

export const OVERTIME_TYPES = ['weekday', 'weekend', 'holiday', 'night'] as const;
export type OvertimeType = (typeof OVERTIME_TYPES)[number];
export const OVERTIME_TYPE_LABELS: Record<OvertimeType, string> = {
  weekday: 'Ngày thường (150%)',
  weekend: 'Ngày nghỉ hằng tuần (200%)',
  holiday: 'Ngày lễ, Tết (300%)',
  night: 'Làm đêm (195%)',
};
/** He so luong lam them theo Bo luat Lao dong 2019 */
export const OVERTIME_DEFAULT_MULTIPLIER: Record<OvertimeType, number> = {
  weekday: 1.5,
  weekend: 2.0,
  holiday: 3.0,
  night: 1.95,
};

/** Ban ghi bang overtime_requests */
export interface OvertimeRequest extends Timestamps {
  id: number;
  employee_id: number;
  work_date: DateString;
  start_time: TimeString;
  end_time: TimeString;
  hours: number;
  overtime_type: OvertimeType;
  rate_multiplier: number;
  /** Quy doi thanh ngay nghi bu thay vi tra luong lam them */
  compensate_with_leave: boolean;
  /** So ngay nghi bu da cong (khi da duyet) */
  comp_leave_days: number | null;
  reason: string;
  status: ApprovalStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
}

export interface OvertimeRequestWithNames extends OvertimeRequest {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  approver_name: string | null;
}
