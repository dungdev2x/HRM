import { z } from 'zod';
import { money, optionalDate, optionalId, optionalMoney, optionalString, requiredDate, requiredId } from '@/lib/validation';
import { CONTRACT_STATUSES, CONTRACT_TYPES } from '@/types/contract';

export const contractSchema = z
  .object({
    contract_no: optionalString(50).transform((v) => (v ? v.toUpperCase() : null)),
    employee_id: requiredId('Nhân viên'),
    contract_type: z.enum(CONTRACT_TYPES, { error: 'Vui lòng chọn loại hợp đồng' }),
    start_date: requiredDate('Ngày bắt đầu'),
    end_date: optionalDate(),
    signed_date: optionalDate(),
    base_salary: money('Lương cơ bản'),
    insurance_salary: optionalMoney(),
    salary_rate: z.coerce.number().min(1, 'Tỷ lệ lương tối thiểu 1%').max(100, 'Tỷ lệ lương tối đa 100%').default(100),
    working_hours_per_week: z.coerce.number().min(1).max(72).default(40),
    job_description: optionalString(5000),
    status: z.enum(CONTRACT_STATUSES).default('draft'),
    file_url: optionalString(500),
    signed_by: optionalId(),
    notes: optionalString(5000),
  })
  .refine((d) => !d.end_date || d.end_date >= d.start_date, {
    message: 'Ngày kết thúc phải sau ngày bắt đầu',
    path: ['end_date'],
  })
  .refine((d) => d.contract_type === 'indefinite' || !!d.end_date, {
    message: 'Hợp đồng có thời hạn cần nhập ngày kết thúc',
    path: ['end_date'],
  });
export type ContractInput = z.infer<typeof contractSchema>;

export const terminateContractSchema = z.object({
  terminated_date: requiredDate('Ngày chấm dứt'),
  termination_reason: optionalString(255),
});
export type TerminateContractInput = z.infer<typeof terminateContractSchema>;
