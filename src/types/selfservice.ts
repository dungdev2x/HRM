import type { DateString, DateTimeString, Timestamps } from './common';
import type { DependentRelationship } from './employee';

/** Cac truong thong tin ca nhan nhan vien duoc phep tu de nghi thay doi */
export const PROFILE_EDITABLE_FIELDS = [
  'phone',
  'personal_email',
  'current_address',
  'permanent_address',
  'marital_status',
  'emergency_contact_name',
  'emergency_contact_phone',
  'emergency_contact_relation',
  'bank_name',
  'bank_account_no',
  'bank_account_name',
  'tax_code',
  'education_level',
  'major',
  'avatar_url',
] as const;
export type ProfileEditableField = (typeof PROFILE_EDITABLE_FIELDS)[number];

export const PROFILE_FIELD_LABELS: Record<ProfileEditableField, string> = {
  phone: 'Điện thoại',
  personal_email: 'Email cá nhân',
  current_address: 'Địa chỉ hiện tại',
  permanent_address: 'Hộ khẩu thường trú',
  marital_status: 'Tình trạng hôn nhân',
  emergency_contact_name: 'Người liên hệ khẩn cấp',
  emergency_contact_phone: 'SĐT liên hệ khẩn cấp',
  emergency_contact_relation: 'Quan hệ với người liên hệ',
  bank_name: 'Ngân hàng',
  bank_account_no: 'Số tài khoản',
  bank_account_name: 'Chủ tài khoản',
  tax_code: 'Mã số thuế cá nhân',
  education_level: 'Trình độ học vấn',
  major: 'Chuyên ngành',
  avatar_url: 'Ảnh đại diện',
};

/** Gia tri cu / moi cua 1 truong */
export interface FieldChange {
  old: string | null;
  new: string | null;
}

export type ProfileChanges = Partial<Record<ProfileEditableField, FieldChange>>;

/** Thong tin nguoi phu thuoc de nghi them */
export interface DependentDraft {
  full_name: string;
  relationship: DependentRelationship;
  date_of_birth: DateString | null;
  national_id: string | null;
  tax_code: string | null;
  is_tax_dependent: boolean;
  deduction_from: DateString | null;
}

/** Thay doi nguoi phu thuoc: them moi hoac go bo (ngung giam tru) */
export type DependentChange =
  | { action: 'add'; data: DependentDraft }
  | { action: 'remove'; dependent_id: number; full_name: string };

export const PROFILE_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type ProfileRequestStatus = (typeof PROFILE_REQUEST_STATUSES)[number];
export const PROFILE_REQUEST_STATUS_LABELS: Record<ProfileRequestStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
};

/** Ban ghi bang profile_change_requests */
export interface ProfileChangeRequest extends Timestamps {
  id: number;
  employee_id: number;
  changes: ProfileChanges;
  dependents_changes: DependentChange[] | null;
  attachment_url: string | null;
  reason: string | null;
  status: ProfileRequestStatus;
  /** Danh sach khoa duoc ap dung khi duyet (truong + 'dep:<index>') */
  applied_fields: string[] | null;
  reviewer_user_id: number | null;
  reviewed_at: DateTimeString | null;
  review_note: string | null;
}

export interface ProfileChangeRequestWithNames extends ProfileChangeRequest {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  reviewer_name: string | null;
}

/** The danh ba (chi thong tin cong viec, khong lo thong tin ca nhan) */
export interface DirectoryEntry {
  id: number;
  employee_code: string;
  full_name: string;
  gender: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  department_id: number | null;
  department_name: string | null;
  position_id: number | null;
  position_name: string | null;
  manager_id: number | null;
  manager_name: string | null;
  hire_date: DateString;
  direct_report_count: number;
}

/** Nut so do to chuc */
export interface OrgChartNode {
  id: string;
  name: string;
  title: string | null;
  subtitle: string | null;
  employee_id: number | null;
  /** So nhan vien cap duoi truc tiep (che do nhan su) hoac tong nhan su (che do phong ban) */
  count: number;
  children: OrgChartNode[];
}
