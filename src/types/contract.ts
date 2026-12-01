import type { DateString, Timestamps } from './common';

export const CONTRACT_TYPES = ['probation', 'fixed_term', 'indefinite', 'seasonal', 'internship', 'service'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];
export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  probation: 'Thử việc',
  fixed_term: 'Xác định thời hạn',
  indefinite: 'Không xác định thời hạn',
  seasonal: 'Thời vụ',
  internship: 'Thực tập',
  service: 'Dịch vụ / Cộng tác viên',
};

export const CONTRACT_STATUSES = ['draft', 'active', 'expired', 'terminated'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  draft: 'Nháp',
  active: 'Hiệu lực',
  expired: 'Hết hạn',
  terminated: 'Chấm dứt',
};

/** Ban ghi bang contracts (hop dong lao dong) */
export interface Contract extends Timestamps {
  id: number;
  contract_no: string;
  employee_id: number;
  contract_type: ContractType;
  start_date: DateString;
  end_date: DateString | null;
  signed_date: DateString | null;
  base_salary: number;
  insurance_salary: number | null;
  salary_rate: number;
  working_hours_per_week: number;
  job_description: string | null;
  status: ContractStatus;
  terminated_date: DateString | null;
  termination_reason: string | null;
  file_url: string | null;
  signed_by: number | null;
  notes: string | null;
}

export interface ContractWithEmployee extends Contract {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  signer_name: string | null;
  /** So ngay con lai den khi het han (NULL neu khong thoi han) */
  days_to_expire: number | null;
}
