import type { DateString, DateTimeString, Timestamps } from './common';

/**
 * Ho so theo thoi gian: quyet dinh nhan su co ngay hieu luc (bang employee_changes).
 * File nay chi chua kieu + hang so (dung duoc ca client va server).
 */

export const EMPLOYEE_CHANGE_TYPES = [
  'promotion',
  'transfer',
  'salary_adjustment',
  'manager_change',
  'employment_change',
  'other',
] as const;
export type EmployeeChangeType = (typeof EMPLOYEE_CHANGE_TYPES)[number];
export const EMPLOYEE_CHANGE_TYPE_LABELS: Record<EmployeeChangeType, string> = {
  promotion: 'Thăng chức / Bổ nhiệm',
  transfer: 'Điều chuyển phòng ban',
  salary_adjustment: 'Điều chỉnh lương',
  manager_change: 'Thay đổi quản lý',
  employment_change: 'Thay đổi loại hình / trạng thái',
  other: 'Khác',
};

export const EMPLOYEE_CHANGE_STATUSES = ['scheduled', 'applied', 'cancelled'] as const;
export type EmployeeChangeStatus = (typeof EMPLOYEE_CHANGE_STATUSES)[number];
export const EMPLOYEE_CHANGE_STATUS_LABELS: Record<EmployeeChangeStatus, string> = {
  scheduled: 'Chờ hiệu lực',
  applied: 'Đã hiệu lực',
  cancelled: 'Đã hủy',
};

/** Cac truong cua employees duoc theo doi theo thoi gian (whitelist) */
export const TRACKED_FIELDS = [
  'department_id',
  'position_id',
  'manager_id',
  'base_salary',
  'insurance_salary',
  'employment_type',
  'status',
] as const;
export type TrackedField = (typeof TRACKED_FIELDS)[number];
export const TRACKED_FIELD_LABELS: Record<TrackedField, string> = {
  department_id: 'Phòng ban',
  position_id: 'Chức vụ',
  manager_id: 'Quản lý trực tiếp',
  base_salary: 'Lương cơ bản',
  insurance_salary: 'Lương đóng BH',
  employment_type: 'Loại hình',
  status: 'Trạng thái',
};

/** Truong luong: chi nguoi co quyen moi duoc xem */
export const SALARY_FIELDS: readonly TrackedField[] = ['base_salary', 'insurance_salary'];

/** Truong hien thi trong form theo tung loai quyet dinh */
export const FIELDS_BY_CHANGE_TYPE: Record<EmployeeChangeType, readonly TrackedField[]> = {
  promotion: ['position_id', 'department_id', 'base_salary', 'insurance_salary'],
  transfer: ['department_id', 'position_id', 'manager_id'],
  salary_adjustment: ['base_salary', 'insurance_salary'],
  manager_change: ['manager_id'],
  employment_change: ['employment_type', 'status'],
  other: TRACKED_FIELDS,
};

export type TrackedValue = string | number | null;

/** Gia tri cac truong duoc theo doi tai 1 thoi diem */
export type TrackedSnapshot = Record<TrackedField, TrackedValue>;

export interface FieldChange {
  from: TrackedValue;
  to: TrackedValue;
}

/** Tap thay doi cua 1 quyet dinh: { department_id: { from: 1, to: 2 } } */
export type ChangeSet = Partial<Record<TrackedField, FieldChange>>;

/** Ban ghi bang employee_changes */
export interface EmployeeChange extends Timestamps {
  id: number;
  employee_id: number;
  change_type: EmployeeChangeType;
  decision_no: string | null;
  decision_date: DateString | null;
  effective_date: DateString;
  changes: ChangeSet;
  status: EmployeeChangeStatus;
  note: string | null;
  attachment_url: string | null;
  created_by: number | null;
  applied_at: DateTimeString | null;
  cancelled_by: number | null;
  cancelled_at: DateTimeString | null;
  cancel_reason: string | null;
}

/**
 * Su kien thay doi dung cho dung lai ho so theo thoi gian.
 * Nguon: quyet dinh (employee_changes) hoac dong qua trinh cong tac cu (employee_job_histories).
 */
export interface ChangeEvent {
  /** Khoa duy nhat, vd 'c12' (quyet dinh) hoac 'h7' (lich su cu) */
  key: string;
  effective_date: DateString;
  status: EmployeeChangeStatus;
  changes: ChangeSet;
  /** Thu tu on dinh khi cung ngay hieu luc (id tang dan) */
  seq: number;
}

/** 1 dong thay doi da dich sang nhan hien thi: "Phòng ban: Kinh doanh → Marketing" */
export interface DisplayFieldChange {
  field: TrackedField;
  label: string;
  from: string;
  to: string;
}

/** 1 muc tren dong thoi gian "Qua trinh & quyet dinh" */
export interface TimelineItem {
  key: string;
  source: 'decision' | 'history';
  /** id trong bang nguon */
  id: number;
  type_label: string;
  /** Sac thai badge loai */
  tone: 'green' | 'purple' | 'blue' | 'yellow' | 'orange' | 'red' | 'gray';
  status: EmployeeChangeStatus;
  effective_date: DateString;
  decision_no: string | null;
  decision_date: DateString | null;
  note: string | null;
  attachment_url: string | null;
  created_by_name: string | null;
  cancel_reason: string | null;
  changes: DisplayFieldChange[];
  /** Co thay doi luong bi an do khong du quyen */
  salary_hidden: boolean;
}

/** Xung dot khi tao quyet dinh */
export interface ChangeConflict {
  field: TrackedField;
  effective_date: DateString;
  /** Quyet dinh/su kien gay xung dot */
  key: string;
  reason: 'same_day_scheduled' | 'later_applied';
}

/** Ho so tai 1 ngay */
export interface EmployeeAsOf {
  employee_id: number;
  date: DateString;
  today: DateString;
  /** past: ngay da qua; today; future: du kien theo cac quyet dinh dang cho hieu luc */
  mode: 'past' | 'today' | 'future';
  snapshot: TrackedSnapshot;
  current: TrackedSnapshot;
  /** Khac biet: from = gia tri tai ngay xem, to = gia tri hom nay */
  diff: { field: TrackedField; from: TrackedValue; to: TrackedValue }[];
  /** Ten hien thi cua cac gia tri (phong ban, chuc vu, quan ly...) */
  display: Record<TrackedField, string>;
  current_display: Record<TrackedField, string>;
  /** Co dang lam viec tai ngay xem (da vao lam, chua nghi) */
  employed: boolean;
}

/** Vi tri cua 1 nhan vien trong to chuc tai 1 ngay */
export interface OrgPlacement {
  id: number;
  full_name: string;
  department_id: number | null;
  department_name: string | null;
  position_id: number | null;
  position_name: string | null;
  position_level: number | null;
  manager_id: number | null;
}
