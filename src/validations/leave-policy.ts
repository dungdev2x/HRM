import { z } from 'zod';
import { optionalString, requiredId, requiredString } from '@/lib/validation';
import { ACCRUAL_METHODS, ACCRUAL_TIMINGS, MONTH_COUNT_RULES, ROUNDING_MODES, SENIORITY_BASES } from '@/lib/leave-policy/types';

const year = (label = 'Năm') => z.coerce.number({ error: `${label} không hợp lệ` }).int().min(2000, `${label} không hợp lệ`).max(2100, `${label} không hợp lệ`);
const days = (label: string, max: number) => z.coerce.number({ error: `${label} phải là số` }).min(0, `${label} không được âm`).max(max, `${label} tối đa ${max}`);
/** Client gui JSON boolean; chap nhan them '1'/'0' */
const flag = () => z.preprocess((v) => (v === '1' || v === 1 ? true : v === '0' || v === 0 ? false : v), z.boolean());

/** Tham so chinh sach (dung cho luu va xem truoc tac dong) */
export const accrualPolicySchema = z
  .object({
    leave_type_id: requiredId('Loại phép'),
    effective_year: year('Năm hiệu lực'),
    name: requiredString('Tên chính sách', 150),
    base_days: days('Số ngày cơ bản', 30).refine((v) => v > 0, 'Số ngày cơ bản phải lớn hơn 0'),
    accrual_method: z.enum(ACCRUAL_METHODS),
    accrual_timing: z.enum(ACCRUAL_TIMINGS),
    seniority_enabled: flag(),
    seniority_step_years: z.coerce.number().int('Phải là số nguyên').min(1, 'Tối thiểu 1 năm').max(30),
    seniority_bonus_days: days('Số ngày cộng thêm', 10),
    seniority_basis: z.enum(SENIORITY_BASES),
    proration_enabled: flag(),
    month_count_rule: z.enum(MONTH_COUNT_RULES),
    month_min_days: z.coerce.number().int('Phải là số nguyên').min(1, 'Tối thiểu 1 ngày').max(31),
    probation_accrues: flag(),
    probation_usable: flag(),
    rounding: z.enum(ROUNDING_MODES),
    carry_over_enabled: flag(),
    carry_over_max_days: days('Số ngày chuyển tối đa', 60),
    carry_over_expiry_month: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().min(1).max(12).nullable()),
    carry_over_expiry_day: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().min(1).max(31).nullable()),
    unpaid_reduces_service: flag(),
    unpaid_grace_days: days('Hạn mức nghỉ không lương', 366),
    allow_negative: flag(),
    max_negative_days: days('Số ngày ứng trước', 30),
    notes: optionalString(500),
  })
  .refine((d) => (d.carry_over_expiry_month === null) === (d.carry_over_expiry_day === null), {
    message: 'Nhập đủ ngày và tháng hết hạn, hoặc để trống cả hai',
    path: ['carry_over_expiry_day'],
  });
export type AccrualPolicyInput = z.infer<typeof accrualPolicySchema>;

export const policyPreviewSchema = z.object({
  policy: accrualPolicySchema,
  year: year(),
});
export type PolicyPreviewInput = z.infer<typeof policyPreviewSchema>;

export const policySaveSchema = z.object({
  policy: accrualPolicySchema,
  /** Tinh lai quy phep cua nam nay ngay sau khi luu (null = khong) */
  recalculate_year: z.preprocess((v) => (v === '' || v === undefined ? null : v), year().nullable()),
});
export type PolicySaveInput = z.infer<typeof policySaveSchema>;

export const policyYearActionSchema = z.object({
  leave_type_id: requiredId('Loại phép'),
  year: year(),
});
export type PolicyYearActionInput = z.infer<typeof policyYearActionSchema>;

export const serviceAdjustmentSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  months: z.coerce.number({ error: 'Số tháng phải là số' }).int('Phải là số nguyên').min(-600).max(600).refine((v) => v !== 0, 'Số tháng phải khác 0'),
  reason: requiredString('Lý do', 255),
});
export type ServiceAdjustmentInput = z.infer<typeof serviceAdjustmentSchema>;
