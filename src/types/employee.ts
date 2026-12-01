import type { DateString, EmploymentType, Gender, PitMethod, Timestamps, DateTimeString } from './common';

export const EMPLOYEE_STATUSES = ['probation', 'active', 'on_leave', 'resigned', 'terminated'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];
export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  probation: 'Thử việc',
  active: 'Đang làm việc',
  on_leave: 'Tạm nghỉ',
  resigned: 'Đã nghỉ việc',
  terminated: 'Chấm dứt HĐ',
};

export const MARITAL_STATUSES = ['single', 'married', 'divorced', 'widowed'] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export const MARITAL_STATUS_LABELS: Record<MaritalStatus, string> = {
  single: 'Độc thân',
  married: 'Đã kết hôn',
  divorced: 'Ly hôn',
  widowed: 'Góa',
};

export const EDUCATION_LEVELS = ['high_school', 'college', 'bachelor', 'master', 'doctor', 'other'] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];
export const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  high_school: 'THPT',
  college: 'Cao đẳng',
  bachelor: 'Đại học',
  master: 'Thạc sĩ',
  doctor: 'Tiến sĩ',
  other: 'Khác',
};

/** Ban ghi bang employees */
export interface Employee extends Timestamps {
  id: number;
  employee_code: string;
  full_name: string;
  gender: Gender;
  date_of_birth: DateString | null;
  place_of_birth: string | null;
  nationality: string;
  ethnicity: string | null;
  marital_status: MaritalStatus;
  national_id: string | null;
  national_id_issued_date: DateString | null;
  national_id_issued_place: string | null;
  tax_code: string | null;
  social_insurance_no: string | null;
  email: string | null;
  personal_email: string | null;
  phone: string | null;
  current_address: string | null;
  permanent_address: string | null;
  education_level: EducationLevel | null;
  major: string | null;
  department_id: number | null;
  position_id: number | null;
  manager_id: number | null;
  employment_type: EmploymentType;
  status: EmployeeStatus;
  hire_date: DateString;
  probation_end_date: DateString | null;
  termination_date: DateString | null;
  termination_reason: string | null;
  base_salary: number;
  insurance_salary: number | null;
  /** Phuong phap tinh thue TNCN */
  pit_method: PitMethod;
  /** Doan vien cong doan (dong doan phi) */
  is_union_member: boolean;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relation: string | null;
  avatar_url: string | null;
  notes: string | null;
  deleted_at: DateTimeString | null;
}

/** Nhan vien kem ten phong ban, chuc vu, quan ly */
export interface EmployeeWithRelations extends Employee {
  department_name: string | null;
  position_name: string | null;
  manager_name: string | null;
}

/** Ban rut gon de hien thi trong danh sach chon */
export interface EmployeeOption {
  id: number;
  employee_code: string;
  full_name: string;
  department_id: number | null;
}

export const DEPENDENT_RELATIONSHIPS = ['child', 'spouse', 'parent', 'sibling', 'other'] as const;
export type DependentRelationship = (typeof DEPENDENT_RELATIONSHIPS)[number];
export const DEPENDENT_RELATIONSHIP_LABELS: Record<DependentRelationship, string> = {
  child: 'Con',
  spouse: 'Vợ/Chồng',
  parent: 'Cha/Mẹ',
  sibling: 'Anh/Chị/Em',
  other: 'Khác',
};

/** Ban ghi bang employee_dependents (nguoi phu thuoc) */
export interface EmployeeDependent extends Timestamps {
  id: number;
  employee_id: number;
  full_name: string;
  relationship: DependentRelationship;
  date_of_birth: DateString | null;
  national_id: string | null;
  tax_code: string | null;
  is_tax_dependent: boolean;
  deduction_from: DateString | null;
  deduction_to: DateString | null;
}

export const DOCUMENT_TYPES = ['cv', 'degree', 'certificate', 'id_card', 'health_check', 'decision', 'other'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  cv: 'CV',
  degree: 'Bằng cấp',
  certificate: 'Chứng chỉ',
  id_card: 'Giấy tờ tùy thân',
  health_check: 'Giấy khám sức khỏe',
  decision: 'Quyết định',
  other: 'Khác',
};

/** Ban ghi bang employee_documents */
export interface EmployeeDocument extends Timestamps {
  id: number;
  employee_id: number;
  title: string;
  document_type: DocumentType;
  file_url: string;
  issued_date: DateString | null;
  expiry_date: DateString | null;
  note: string | null;
  uploaded_by: number | null;
}

export const JOB_CHANGE_TYPES = [
  'hire',
  'promotion',
  'transfer',
  'salary_change',
  'demotion',
  'termination',
  'other',
] as const;
export type JobChangeType = (typeof JOB_CHANGE_TYPES)[number];
export const JOB_CHANGE_TYPE_LABELS: Record<JobChangeType, string> = {
  hire: 'Tuyển dụng',
  promotion: 'Thăng chức',
  transfer: 'Điều chuyển',
  salary_change: 'Điều chỉnh lương',
  demotion: 'Giáng chức',
  termination: 'Nghỉ việc',
  other: 'Khác',
};

/** Ban ghi bang employee_job_histories (qua trinh cong tac) */
export interface EmployeeJobHistory extends Timestamps {
  id: number;
  employee_id: number;
  change_type: JobChangeType;
  effective_date: DateString;
  decision_no: string | null;
  from_department_id: number | null;
  to_department_id: number | null;
  from_position_id: number | null;
  to_position_id: number | null;
  old_salary: number | null;
  new_salary: number | null;
  note: string | null;
  created_by: number | null;
}

export interface EmployeeJobHistoryWithNames extends EmployeeJobHistory {
  from_department_name: string | null;
  to_department_name: string | null;
  from_position_name: string | null;
  to_position_name: string | null;
}

export const RESIGNATION_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'] as const;
export type ResignationStatus = (typeof RESIGNATION_STATUSES)[number];
export const RESIGNATION_STATUS_LABELS: Record<ResignationStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
  completed: 'Đã hoàn tất',
};

/** Ban ghi bang resignation_requests */
export interface ResignationRequest extends Timestamps {
  id: number;
  employee_id: number;
  submitted_date: DateString;
  expected_last_day: DateString;
  approved_last_day: DateString | null;
  reason: string;
  handover_to: number | null;
  handover_note: string | null;
  assets_returned: boolean;
  final_settlement_done: boolean;
  status: ResignationStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
}

export interface ResignationRequestWithNames extends ResignationRequest {
  employee_name: string;
  employee_code: string;
  department_name: string | null;
  handover_name: string | null;
  approver_name: string | null;
}
