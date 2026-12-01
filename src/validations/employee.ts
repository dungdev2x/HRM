import { z } from 'zod';
import {
  bool,
  money,
  optionalDate,
  optionalEmail,
  optionalId,
  optionalMoney,
  optionalString,
  requiredDate,
  requiredString,
} from '@/lib/validation';
import { EMPLOYMENT_TYPES, GENDERS, PIT_METHODS } from '@/types/common';
import {
  DEPENDENT_RELATIONSHIPS,
  DOCUMENT_TYPES,
  EDUCATION_LEVELS,
  EMPLOYEE_STATUSES,
  JOB_CHANGE_TYPES,
  MARITAL_STATUSES,
} from '@/types/employee';

export const employeeSchema = z.object({
  employee_code: optionalString(30).transform((v) => (v ? v.toUpperCase() : null)),
  full_name: requiredString('Họ tên', 150),
  gender: z.enum(GENDERS, { error: 'Giới tính không hợp lệ' }),
  date_of_birth: optionalDate(),
  place_of_birth: optionalString(255),
  nationality: optionalString(80).transform((v) => v ?? 'Việt Nam'),
  ethnicity: optionalString(80),
  marital_status: z.enum(MARITAL_STATUSES).default('single'),
  national_id: optionalString(20),
  national_id_issued_date: optionalDate(),
  national_id_issued_place: optionalString(255),
  tax_code: optionalString(20),
  social_insurance_no: optionalString(20),
  email: optionalEmail(),
  personal_email: optionalEmail(),
  phone: optionalString(30),
  current_address: optionalString(255),
  permanent_address: optionalString(255),
  education_level: z.enum(EDUCATION_LEVELS).nullish().transform((v) => v ?? null),
  major: optionalString(150),
  department_id: optionalId(),
  position_id: optionalId(),
  manager_id: optionalId(),
  employment_type: z.enum(EMPLOYMENT_TYPES).default('full_time'),
  status: z.enum(EMPLOYEE_STATUSES).default('probation'),
  hire_date: requiredDate('Ngày vào làm'),
  probation_end_date: optionalDate(),
  base_salary: money('Lương cơ bản').default(0),
  insurance_salary: optionalMoney(),
  pit_method: z.enum(PIT_METHODS, { error: 'Phương pháp tính thuế không hợp lệ' }).default('progressive'),
  is_union_member: bool(),
  bank_name: optionalString(150),
  bank_account_no: optionalString(50),
  bank_account_name: optionalString(150),
  emergency_contact_name: optionalString(150),
  emergency_contact_phone: optionalString(30),
  emergency_contact_relation: optionalString(80),
  avatar_url: optionalString(500),
  notes: optionalString(5000),
});
export type EmployeeInput = z.infer<typeof employeeSchema>;

export const dependentSchema = z.object({
  full_name: requiredString('Họ tên', 150),
  relationship: z.enum(DEPENDENT_RELATIONSHIPS, { error: 'Vui lòng chọn quan hệ' }),
  date_of_birth: optionalDate(),
  national_id: optionalString(20),
  tax_code: optionalString(20),
  is_tax_dependent: bool(),
  deduction_from: optionalDate(),
  deduction_to: optionalDate(),
});
export type DependentInput = z.infer<typeof dependentSchema>;

export const documentSchema = z.object({
  title: requiredString('Tên tài liệu', 255),
  document_type: z.enum(DOCUMENT_TYPES).default('other'),
  file_url: requiredString('File', 500),
  issued_date: optionalDate(),
  expiry_date: optionalDate(),
  note: optionalString(255),
});
export type DocumentInput = z.infer<typeof documentSchema>;

export const jobHistorySchema = z.object({
  change_type: z.enum(JOB_CHANGE_TYPES, { error: 'Vui lòng chọn loại thay đổi' }),
  effective_date: requiredDate('Ngày hiệu lực'),
  decision_no: optionalString(50),
  from_department_id: optionalId(),
  to_department_id: optionalId(),
  from_position_id: optionalId(),
  to_position_id: optionalId(),
  old_salary: optionalMoney(),
  new_salary: optionalMoney(),
  note: optionalString(500),
});
export type JobHistoryInput = z.infer<typeof jobHistorySchema>;
