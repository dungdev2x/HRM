import { z } from 'zod';
import {
  bool,
  money,
  optionalDate,
  optionalId,
  optionalMoney,
  optionalString,
  requiredDate,
  requiredId,
  requiredString,
} from '@/lib/validation';
import { ADJUSTMENT_TYPES, ALLOWANCE_CALCULATION_TYPES, BONUS_TYPES, DISCIPLINE_LEVELS, REWARD_TYPES } from '@/types/payroll';

export const allowanceTypeSchema = z.object({
  code: requiredString('Mã phụ cấp', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên phụ cấp', 150),
  is_taxable: bool(),
  tax_exempt_limit: money('Mức miễn thuế').default(0),
  is_insurable: bool(),
  calculation_type: z.enum(ALLOWANCE_CALCULATION_TYPES, { error: 'Cách tính không hợp lệ' }),
  default_amount: money('Mức mặc định').default(0),
  description: optionalString(255),
  is_active: bool(),
});
export type AllowanceTypeInput = z.infer<typeof allowanceTypeSchema>;

export const employeeAllowanceSchema = z
  .object({
    employee_id: requiredId('Nhân viên'),
    allowance_type_id: requiredId('Loại phụ cấp'),
    amount: money('Số tiền'),
    effective_from: requiredDate('Ngày hiệu lực'),
    effective_to: optionalDate(),
    note: optionalString(255),
  })
  .refine((d) => !d.effective_to || d.effective_to >= d.effective_from, {
    message: 'Ngày kết thúc phải sau ngày hiệu lực',
    path: ['effective_to'],
  });
export type EmployeeAllowanceInput = z.infer<typeof employeeAllowanceSchema>;

export const payrollPeriodSchema = z.object({
  year: z.coerce.number({ error: 'Năm là bắt buộc' }).int().min(2000, 'Năm không hợp lệ').max(2100, 'Năm không hợp lệ'),
  month: z.coerce.number({ error: 'Tháng là bắt buộc' }).int().min(1, 'Tháng không hợp lệ').max(12, 'Tháng không hợp lệ'),
  standard_work_days: z.union([z.coerce.number().positive('Số ngày công phải lớn hơn 0').max(31), z.null(), z.undefined()]).optional(),
  payment_date: optionalDate(),
  note: optionalString(255),
});
export type PayrollPeriodInput = z.infer<typeof payrollPeriodSchema>;

export const payrollPeriodUpdateSchema = z.object({
  standard_work_days: z.coerce.number({ error: 'Số ngày công là bắt buộc' }).positive('Số ngày công phải lớn hơn 0').max(31),
  payment_date: optionalDate(),
  note: optionalString(255),
});
export type PayrollPeriodUpdateInput = z.infer<typeof payrollPeriodUpdateSchema>;

export const rewardDisciplineSchema = z
  .object({
    employee_id: requiredId('Nhân viên'),
    record_type: z.enum(REWARD_TYPES, { error: 'Loại không hợp lệ' }),
    title: requiredString('Tiêu đề', 255),
    reason: optionalString(5000),
    discipline_level: z
      .enum(DISCIPLINE_LEVELS)
      .nullish()
      .or(z.literal(''))
      .transform((v) => (v ? v : null)),
    amount: money('Số tiền').default(0),
    decision_no: optionalString(50),
    decision_date: requiredDate('Ngày quyết định'),
    include_in_payroll: bool(),
  })
  .transform((d) => ({ ...d, discipline_level: d.record_type === 'discipline' ? d.discipline_level : null }));
export type RewardDisciplineInput = z.infer<typeof rewardDisciplineSchema>;

/** Body cap nhat cau hinh: map key -> gia tri dang chuoi/so/boolean */
export const settingsUpdateSchema = z.record(
  z.string().min(1),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;

/** Dieu chinh luong thu cong cho 1 nhan vien trong ky */
export const payrollAdjustmentSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  adjustment_type: z.enum(ADJUSTMENT_TYPES, { error: 'Vui lòng chọn loại điều chỉnh' }),
  name: requiredString('Nội dung', 150),
  amount: money('Số tiền').refine((v) => v > 0, 'Số tiền phải lớn hơn 0'),
  is_taxable: bool(),
  note: optionalString(255),
});
export type PayrollAdjustmentInput = z.infer<typeof payrollAdjustmentSchema>;

// ============================================================
// Mo rong luong (dot 2)
// ============================================================

/** 1 bac luong trong 1 ngach */
export const salaryGradeSchema = z.object({
  code: requiredString('Mã ngạch', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên ngạch', 150),
  step: z.coerce.number({ error: 'Bậc là bắt buộc' }).int().min(1, 'Bậc từ 1 trở lên').max(50, 'Bậc tối đa 50'),
  position_id: optionalId(),
  coefficient: optionalMoney(),
  base_amount: money('Mức lương').refine((v) => v > 0, 'Mức lương phải lớn hơn 0'),
  effective_from: requiredDate('Ngày hiệu lực'),
  is_active: bool(),
  description: optionalString(255),
  /** Khi sua muc luong: cap nhat luong co ban cho nhan vien dang huong bac nay */
  sync_employees: bool(),
});
export type SalaryGradeInput = z.infer<typeof salaryGradeSchema>;

/** Ap dung bac luong cho 1 nhan vien */
export const applySalaryGradeSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  effective_date: requiredDate('Ngày hiệu lực'),
  decision_no: optionalString(50),
  note: optionalString(255),
});
export type ApplySalaryGradeInput = z.infer<typeof applySalaryGradeSchema>;

const optionalPositive = () => optionalMoney();

export const bonusBatchSchema = z
  .object({
    name: requiredString('Tên đợt thưởng', 150),
    bonus_type: z.enum(BONUS_TYPES, { error: 'Vui lòng chọn loại thưởng' }),
    year: z.coerce.number({ error: 'Năm là bắt buộc' }).int().min(2000).max(2100),
    payroll_period_id: optionalId(),
    note: optionalString(255),
    // Tham so tinh
    min_months: optionalPositive(),
    review_cycle_id: optionalId(),
    target_amount: optionalPositive(),
    target_percent: optionalPositive(),
    max_factor: optionalPositive(),
  })
  .refine((d) => d.bonus_type !== 'kpi' || d.review_cycle_id !== null, {
    message: 'Thưởng KPI cần chọn kỳ đánh giá',
    path: ['review_cycle_id'],
  })
  .refine((d) => d.bonus_type !== 'kpi' || d.target_amount !== null || d.target_percent !== null, {
    message: 'Nhập mức thưởng mục tiêu (số tiền hoặc % lương)',
    path: ['target_amount'],
  });
export type BonusBatchInput = z.infer<typeof bonusBatchSchema>;

export const bonusBatchUpdateSchema = z.object({
  name: requiredString('Tên đợt thưởng', 150),
  payroll_period_id: optionalId(),
  note: optionalString(255),
});
export type BonusBatchUpdateInput = z.infer<typeof bonusBatchUpdateSchema>;

export const bonusItemSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  base_amount: money('Cơ sở tính').default(0),
  factor: z.coerce.number().min(0, 'Hệ số không được âm').max(100).default(1),
  amount: money('Số tiền'),
  is_taxable: bool(),
  note: optionalString(255),
});
export type BonusItemInput = z.infer<typeof bonusItemSchema>;
