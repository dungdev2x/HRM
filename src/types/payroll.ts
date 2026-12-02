import type { DateString, DateTimeString, PitMethod, Timestamps } from './common';

export const ALLOWANCE_CALCULATION_TYPES = ['fixed', 'per_workday'] as const;
export type AllowanceCalculationType = (typeof ALLOWANCE_CALCULATION_TYPES)[number];
export const ALLOWANCE_CALCULATION_TYPE_LABELS: Record<AllowanceCalculationType, string> = {
  fixed: 'Cố định theo tháng',
  per_workday: 'Theo ngày công',
};

/** Ban ghi bang allowance_types */
export interface AllowanceType extends Timestamps {
  id: number;
  code: string;
  name: string;
  is_taxable: boolean;
  tax_exempt_limit: number;
  is_insurable: boolean;
  calculation_type: AllowanceCalculationType;
  default_amount: number;
  description: string | null;
  is_active: boolean;
}

/** Ban ghi bang employee_allowances */
export interface EmployeeAllowance extends Timestamps {
  id: number;
  employee_id: number;
  allowance_type_id: number;
  amount: number;
  effective_from: DateString;
  effective_to: DateString | null;
  note: string | null;
}

export interface EmployeeAllowanceWithNames extends EmployeeAllowance {
  employee_code: string;
  employee_name: string;
  allowance_name: string;
  allowance_code: string;
  is_taxable: boolean;
  is_insurable: boolean;
}

export const PAYROLL_PERIOD_STATUSES = ['draft', 'calculated', 'approved', 'paid'] as const;
export type PayrollPeriodStatus = (typeof PAYROLL_PERIOD_STATUSES)[number];
export const PAYROLL_PERIOD_STATUS_LABELS: Record<PayrollPeriodStatus, string> = {
  draft: 'Nháp',
  calculated: 'Đã tính lương',
  approved: 'Đã duyệt',
  paid: 'Đã chi trả',
};

/** Ban ghi bang payroll_periods (ky luong) */
export interface PayrollPeriod extends Timestamps {
  id: number;
  code: string;
  name: string;
  year: number;
  month: number;
  start_date: DateString;
  end_date: DateString;
  standard_work_days: number;
  payment_date: DateString | null;
  status: PayrollPeriodStatus;
  total_gross: number;
  total_net: number;
  total_employer_cost: number;
  calculated_at: DateTimeString | null;
  approved_by: number | null;
  approved_at: DateTimeString | null;
  paid_at: DateTimeString | null;
  note: string | null;
  /** Phien ban cong thuc luong gan voi ky (gan khi tinh luong lan dau) */
  formula_version_id?: number | null;
}

export interface PayrollPeriodWithStats extends PayrollPeriod {
  payslip_count: number;
  approver_name: string | null;
}

export const PAYSLIP_STATUSES = ['draft', 'confirmed', 'paid'] as const;
export type PayslipStatus = (typeof PAYSLIP_STATUSES)[number];
export const PAYSLIP_STATUS_LABELS: Record<PayslipStatus, string> = {
  draft: 'Nháp',
  confirmed: 'Đã xác nhận',
  paid: 'Đã trả',
};

/** Ban ghi bang payslips (phieu luong) */
export interface Payslip extends Timestamps {
  id: number;
  payroll_period_id: number;
  employee_id: number;
  department_id: number | null;
  base_salary: number;
  insurance_salary: number;
  salary_rate: number;
  standard_work_days: number;
  actual_work_days: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  holiday_days: number;
  overtime_hours: number;
  salary_by_workdays: number;
  overtime_pay: number;
  overtime_tax_exempt: number;
  total_allowances: number;
  taxable_allowances: number;
  bonus: number;
  gross_income: number;
  social_insurance: number;
  health_insurance: number;
  unemployment_insurance: number;
  union_fee: number;
  employer_social_insurance: number;
  employer_health_insurance: number;
  employer_unemployment_insurance: number;
  employer_union_fee: number;
  dependents_count: number;
  pit_method: PitMethod;
  other_earnings: number;
  personal_deduction: number;
  dependent_deduction: number;
  taxable_income: number;
  personal_income_tax: number;
  penalty_deduction: number;
  advance_deduction: number;
  other_deductions: number;
  net_salary: number;
  status: PayslipStatus;
  note: string | null;
  /** Lan gui phieu luong qua email gan nhat */
  email_sent_at: DateTimeString | null;
}

export interface PayslipWithEmployee extends Payslip {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  position_name: string | null;
  period_code: string;
  period_name: string;
  bank_name: string | null;
  bank_account_no: string | null;
}

export const PAYSLIP_ITEM_TYPES = ['earning', 'deduction', 'employer_contribution', 'info'] as const;
export type PayslipItemType = (typeof PAYSLIP_ITEM_TYPES)[number];

/** Ban ghi bang payslip_items (dong chi tiet phieu luong) */
export interface PayslipItem {
  id: number;
  payslip_id: number;
  item_type: PayslipItemType;
  code: string;
  name: string;
  amount: number;
  sort_order: number;
}

/** Bac thue luy tien tung phan */
export interface TaxBracket {
  /** Thu nhap tinh thue toi da cua bac (VND/thang); null = khong gioi han */
  up_to: number | null;
  /** Thue suat (vd 0.05 = 5%) */
  rate: number;
}

/** Cau hinh tinh luong, doc tu bang system_settings */
export interface PayrollConfig {
  personal_deduction: number;
  dependent_deduction: number;
  base_salary_reference: number;
  insurance_cap_multiplier: number;
  regional_min_wage: number;
  employee_si_rate: number;
  employee_hi_rate: number;
  employee_ui_rate: number;
  employer_si_rate: number;
  employer_hi_rate: number;
  employer_ui_rate: number;
  union_fee_rate: number;
  /** Tran doan phi = he so x luong co so */
  union_fee_cap_multiplier: number;
  employer_union_fee_rate: number;
  tax_brackets: TaxBracket[];
  /** Thue suat khau tru co dinh (vd 0.1) */
  flat_tax_rate: number;
  /** Nguong thu nhap bat dau khau tru co dinh */
  flat_tax_threshold: number;
  standard_hours_per_day: number;
}

export const ADJUSTMENT_TYPES = ['earning', 'deduction'] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];
export const ADJUSTMENT_TYPE_LABELS: Record<AdjustmentType, string> = {
  earning: 'Cộng thêm',
  deduction: 'Khấu trừ',
};

/** Lua chon loai dieu chinh cho o select */
export function toAdjustmentOptions(): { value: AdjustmentType; label: string }[] {
  return ADJUSTMENT_TYPES.map((t) => ({ value: t, label: ADJUSTMENT_TYPE_LABELS[t] }));
}

/** Ban ghi bang payroll_adjustments (dieu chinh thu cong theo ky luong) */
export interface PayrollAdjustment extends Timestamps {
  id: number;
  payroll_period_id: number;
  employee_id: number;
  adjustment_type: AdjustmentType;
  name: string;
  amount: number;
  is_taxable: boolean;
  note: string | null;
  created_by: number | null;
}

export interface PayrollAdjustmentWithNames extends PayrollAdjustment {
  employee_code: string;
  employee_name: string;
  creator_name: string | null;
}

/** Dong dieu chinh dua vao ham tinh luong */
export interface CalculationAdjustment {
  adjustment_type: AdjustmentType;
  name: string;
  amount: number;
  is_taxable: boolean;
}

/** Dau vao cho ham tinh luong thuan (pure function) */
export interface PayrollCalculationInput {
  base_salary: number;
  insurance_salary: number;
  salary_rate: number;
  standard_work_days: number;
  actual_work_days: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  holiday_days: number;
  overtime: { hours: number; multiplier: number }[];
  allowances: {
    code: string;
    name: string;
    amount: number;
    is_taxable: boolean;
    tax_exempt_limit: number;
    calculation_type: AllowanceCalculationType;
  }[];
  bonus: number;
  penalty: number;
  advance: number;
  /** Khau tru khac ngoai cac dong dieu chinh */
  other_deductions: number;
  /** Cac khoan dieu chinh thu cong (cong them / khau tru) */
  adjustments: CalculationAdjustment[];
  dependents_count: number;
  is_union_member: boolean;
  pit_method: PitMethod;
}

/** Ket qua tinh luong */
export interface PayrollCalculationResult {
  salary_by_workdays: number;
  overtime_pay: number;
  overtime_tax_exempt: number;
  total_allowances: number;
  taxable_allowances: number;
  gross_income: number;
  insurance_base: number;
  social_insurance: number;
  health_insurance: number;
  unemployment_insurance: number;
  union_fee: number;
  employer_social_insurance: number;
  employer_health_insurance: number;
  employer_unemployment_insurance: number;
  employer_union_fee: number;
  personal_deduction: number;
  dependent_deduction: number;
  taxable_income: number;
  personal_income_tax: number;
  /** Tong cong them thu cong (gom thu nhap theo cong thuc) */
  other_earnings: number;
  /** Tong khau tru khac (gom dieu chinh khau tru va khau tru theo cong thuc) */
  other_deductions: number;
  /** Tong thu nhap tu thanh phan cong thuc (da gom trong other_earnings) */
  formula_earnings?: number;
  /** Tong khau tru tu thanh phan cong thuc (da gom trong other_deductions) */
  formula_deductions?: number;
  net_salary: number;
  employer_cost: number;
  items: Omit<PayslipItem, 'id' | 'payslip_id'>[];
}

export const REWARD_TYPES = ['reward', 'discipline'] as const;
export type RewardType = (typeof REWARD_TYPES)[number];
export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  reward: 'Khen thưởng',
  discipline: 'Kỷ luật',
};

export const DISCIPLINE_LEVELS = ['reprimand', 'warning', 'salary_reduction', 'demotion', 'dismissal'] as const;
export type DisciplineLevel = (typeof DISCIPLINE_LEVELS)[number];
export const DISCIPLINE_LEVEL_LABELS: Record<DisciplineLevel, string> = {
  reprimand: 'Khiển trách',
  warning: 'Cảnh cáo',
  salary_reduction: 'Kéo dài thời hạn nâng lương',
  demotion: 'Cách chức',
  dismissal: 'Sa thải',
};

/** Ban ghi bang rewards_disciplines */
export interface RewardDiscipline extends Timestamps {
  id: number;
  employee_id: number;
  record_type: RewardType;
  title: string;
  reason: string | null;
  discipline_level: DisciplineLevel | null;
  amount: number;
  decision_no: string | null;
  decision_date: DateString;
  include_in_payroll: boolean;
  payroll_period_id: number | null;
  created_by: number | null;
}

export interface RewardDisciplineWithEmployee extends RewardDiscipline {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  period_code: string | null;
}

/** Dinh nghia 1 tham so cau hinh he thong (dung cho seed va man hinh cau hinh) */
export interface SettingDefinition {
  key: string;
  value: string;
  value_type: 'string' | 'number' | 'boolean' | 'json';
  group_name: string;
  label: string;
  description: string | null;
}

/** Nhan hien thi cho cac nhom cau hinh */
export const SETTING_GROUP_LABELS: Record<string, string> = {
  company: 'Thông tin công ty',
  attendance: 'Chấm công',
  payroll: 'Lương, bảo hiểm & thuế TNCN',
  finance: 'Tài chính',
  security: 'Bảo mật đăng nhập',
  jobs: 'Tác vụ tự động & nhắc việc',
  onboarding: 'Tiếp nhận & thử việc',
  imports: 'Nhập dữ liệu',
  approval: 'Phê duyệt',
  leave: 'Nghỉ phép',
  social: 'Bảng tin & nhân viên của tháng',
  points: 'Điểm thưởng',
  appearance: 'Giao diện',
  general: 'Chung',
};

// ============================================================
// Mo rong luong (dot 2): thang bang luong, thuong, quyet toan, bao cao BHXH
// ============================================================

/** Ban ghi bang salary_grades (1 dong = 1 bac trong 1 ngach) */
export interface SalaryGrade extends Timestamps {
  id: number;
  code: string;
  name: string;
  step: number;
  position_id: number | null;
  coefficient: number | null;
  base_amount: number;
  effective_from: DateString;
  is_active: boolean;
  description: string | null;
}

export interface SalaryGradeWithStats extends SalaryGrade {
  position_name: string | null;
  employee_count: number;
}

/** Nhom bac theo ngach de hien thi */
export interface SalaryGradeGroup {
  code: string;
  name: string;
  position_name: string | null;
  steps: SalaryGradeWithStats[];
}

export const BONUS_TYPES = ['thirteenth_month', 'kpi', 'commission', 'other'] as const;
export type BonusType = (typeof BONUS_TYPES)[number];
export const BONUS_TYPE_LABELS: Record<BonusType, string> = {
  thirteenth_month: 'Lương tháng 13',
  kpi: 'Thưởng theo KPI',
  commission: 'Hoa hồng',
  other: 'Thưởng khác',
};

export const BONUS_STATUSES = ['draft', 'approved', 'paid'] as const;
export type BonusStatus = (typeof BONUS_STATUSES)[number];
export const BONUS_STATUS_LABELS: Record<BonusStatus, string> = {
  draft: 'Nháp',
  approved: 'Đã duyệt',
  paid: 'Đã chi trả',
};

/** Tham so tinh thuong (luu JSON trong bonus_batches.params) */
export interface BonusParams {
  /** Thang 13: so thang lam viec toi thieu de duoc huong */
  min_months?: number;
  /** KPI: ky danh gia lay ket qua */
  review_cycle_id?: number;
  /** KPI: muc thuong muc tieu co dinh / nguoi */
  target_amount?: number;
  /** KPI: muc thuong muc tieu = % luong co ban (dung khi khong co target_amount) */
  target_percent?: number;
  /** KPI: he so dat toi da (vd 1.5 = 150%) */
  max_factor?: number;
}

/** Ban ghi bang bonus_batches */
export interface BonusBatch extends Timestamps {
  id: number;
  name: string;
  bonus_type: BonusType;
  year: number;
  payroll_period_id: number | null;
  status: BonusStatus;
  params: BonusParams | null;
  note: string | null;
  approved_by: number | null;
  approved_at: DateTimeString | null;
  created_by: number | null;
}

export interface BonusBatchWithStats extends BonusBatch {
  period_code: string | null;
  period_status: PayrollPeriodStatus | null;
  item_count: number;
  total_amount: number;
  approver_name: string | null;
}

/** Ban ghi bang bonus_items */
export interface BonusItem extends Timestamps {
  id: number;
  bonus_batch_id: number;
  employee_id: number;
  base_amount: number;
  factor: number;
  amount: number;
  is_taxable: boolean;
  note: string | null;
}

export interface BonusItemWithEmployee extends BonusItem {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
}

/** Dong quyet toan thue TNCN nam (tham khao) */
export interface TaxFinalizationRow {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  tax_code: string | null;
  months: number;
  total_income: number;
  assessable_income: number;
  insurance: number;
  personal_deduction: number;
  dependent_deduction: number;
  annual_taxable_income: number;
  tax_due: number;
  tax_withheld: number;
  /** > 0: nop them, < 0: duoc hoan */
  difference: number;
}

export const INSURANCE_CHANGE_TYPES = ['increase', 'decrease', 'adjust'] as const;
export type InsuranceChangeType = (typeof INSURANCE_CHANGE_TYPES)[number];
export const INSURANCE_CHANGE_TYPE_LABELS: Record<InsuranceChangeType, string> = {
  increase: 'Tăng',
  decrease: 'Giảm',
  adjust: 'Điều chỉnh mức đóng',
};

/** Dong bao cao tang / giam lao dong dong BHXH */
export interface InsuranceChangeRow {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  social_insurance_no: string | null;
  department_name: string | null;
  change_type: InsuranceChangeType;
  reason: string;
  effective_date: DateString;
  old_salary: number | null;
  new_salary: number | null;
}

export const BANK_FILE_FORMATS = ['generic', 'vcb', 'tcb', 'bidv'] as const;
export type BankFileFormat = (typeof BANK_FILE_FORMATS)[number];
export const BANK_FILE_FORMAT_LABELS: Record<BankFileFormat, string> = {
  generic: 'CSV chung',
  vcb: 'Vietcombank (Excel)',
  tcb: 'Techcombank (Excel)',
  bidv: 'BIDV (Excel)',
};
