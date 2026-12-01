import type { ApprovalStatus, DateString, DateTimeString, TimeString, Timestamps } from './common';

/** Ban ghi bang work_shifts (ca lam viec) */
export interface WorkShift extends Timestamps {
  id: number;
  code: string;
  name: string;
  start_time: TimeString;
  end_time: TimeString;
  break_start: TimeString | null;
  break_end: TimeString | null;
  work_hours: number;
  late_grace_minutes: number;
  early_grace_minutes: number;
  is_night_shift: boolean;
  is_default: boolean;
  is_active: boolean;
}

/** Ban ghi bang shift_assignments (phan ca) */
export interface ShiftAssignment extends Timestamps {
  id: number;
  employee_id: number;
  shift_id: number;
  effective_from: DateString;
  effective_to: DateString | null;
  /** Danh sach thu, vd '1,2,3,4,5' (1 = Thu 2, 7 = Chu nhat) */
  weekdays: string;
  note: string | null;
}

export interface ShiftAssignmentWithNames extends ShiftAssignment {
  employee_name: string;
  employee_code: string;
  shift_name: string;
  shift_code: string;
}

/** Ban ghi bang holidays */
export interface Holiday extends Timestamps {
  id: number;
  name: string;
  holiday_date: DateString;
  is_paid: boolean;
  is_recurring: boolean;
  description: string | null;
}

export const CHECK_METHODS = ['web', 'machine', 'mobile', 'manual'] as const;
export type CheckMethod = (typeof CHECK_METHODS)[number];
export const CHECK_METHOD_LABELS: Record<CheckMethod, string> = {
  web: 'Web',
  machine: 'Máy chấm công',
  mobile: 'Di động',
  manual: 'Nhập tay',
};

export const ATTENDANCE_STATUSES = [
  'present',
  'late',
  'early_leave',
  'absent',
  'on_leave',
  'holiday',
  'business_trip',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Có mặt',
  late: 'Đi muộn',
  early_leave: 'Về sớm',
  absent: 'Vắng mặt',
  on_leave: 'Nghỉ phép',
  holiday: 'Nghỉ lễ',
  business_trip: 'Công tác',
};

/** Ban ghi bang attendance_records */
export interface AttendanceRecord extends Timestamps {
  id: number;
  employee_id: number;
  work_date: DateString;
  shift_id: number | null;
  check_in_at: DateTimeString | null;
  check_out_at: DateTimeString | null;
  check_in_method: CheckMethod;
  check_in_ip: string | null;
  check_out_ip: string | null;
  late_minutes: number;
  early_leave_minutes: number;
  worked_minutes: number;
  work_day_value: number;
  status: AttendanceStatus;
  note: string | null;
}

export interface AttendanceRecordWithEmployee extends AttendanceRecord {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  shift_name: string | null;
}

/** Tong hop cong theo thang cua 1 nhan vien */
export interface AttendanceMonthlySummary {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  work_days: number;
  late_count: number;
  late_minutes: number;
  early_leave_count: number;
  absent_days: number;
  leave_days: number;
  overtime_hours: number;
}

/** Ban ghi bang attendance_adjustments (don giai trinh cham cong) */
export interface AttendanceAdjustment extends Timestamps {
  id: number;
  employee_id: number;
  work_date: DateString;
  requested_check_in: DateTimeString | null;
  requested_check_out: DateTimeString | null;
  reason: string;
  status: ApprovalStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
}

export interface AttendanceAdjustmentWithNames extends AttendanceAdjustment {
  employee_code: string;
  employee_name: string;
  approver_name: string | null;
}

/** Trang thai cham cong hom nay cua nguoi dung hien tai */
export interface TodayAttendance {
  work_date: DateString;
  record: AttendanceRecord | null;
  shift: WorkShift | null;
  can_check_in: boolean;
  can_check_out: boolean;
}
