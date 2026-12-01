import { DEFAULT_SETTINGS, DEFAULT_TAX_BRACKETS } from '../src/config/default-settings';
import type { PayrollCalculationInput, PayrollConfig } from '../src/types/payroll';

const num = (key: string): number => Number(DEFAULT_SETTINGS.find((s) => s.key === `payroll.${key}`)?.value ?? 0);

/** Cau hinh luong mac dinh (dung gia tri trong default-settings) */
export function defaultPayrollConfig(overrides: Partial<PayrollConfig> = {}): PayrollConfig {
  return {
    personal_deduction: num('personal_deduction'),
    dependent_deduction: num('dependent_deduction'),
    base_salary_reference: num('base_salary_reference'),
    insurance_cap_multiplier: num('insurance_cap_multiplier'),
    regional_min_wage: num('regional_min_wage'),
    employee_si_rate: num('employee_si_rate'),
    employee_hi_rate: num('employee_hi_rate'),
    employee_ui_rate: num('employee_ui_rate'),
    employer_si_rate: num('employer_si_rate'),
    employer_hi_rate: num('employer_hi_rate'),
    employer_ui_rate: num('employer_ui_rate'),
    union_fee_rate: num('union_fee_rate'),
    union_fee_cap_multiplier: num('union_fee_cap_multiplier'),
    employer_union_fee_rate: num('employer_union_fee_rate'),
    tax_brackets: DEFAULT_TAX_BRACKETS,
    flat_tax_rate: num('flat_tax_rate'),
    flat_tax_threshold: num('flat_tax_threshold'),
    standard_hours_per_day: 8,
    ...overrides,
  };
}

/** Dau vao chuan: luong 30tr, du cong 22/22, khong phu cap / OT */
export function baseInput(overrides: Partial<PayrollCalculationInput> = {}): PayrollCalculationInput {
  return {
    base_salary: 30_000_000,
    insurance_salary: 30_000_000,
    salary_rate: 100,
    standard_work_days: 22,
    actual_work_days: 22,
    paid_leave_days: 0,
    unpaid_leave_days: 0,
    holiday_days: 0,
    overtime: [],
    allowances: [],
    bonus: 0,
    penalty: 0,
    advance: 0,
    other_deductions: 0,
    adjustments: [],
    dependents_count: 0,
    is_union_member: false,
    pit_method: 'progressive',
    ...overrides,
  };
}
