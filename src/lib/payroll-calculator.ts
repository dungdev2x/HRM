/**
 * Ham tinh luong thuan (pure function) - khong truy cap DB.
 * Co the dung o server, client hoac test doc lap.
 */
import type {
  PayrollCalculationInput,
  PayrollCalculationResult,
  PayrollConfig,
  PayslipItem,
  TaxBracket,
} from '../types/payroll';
import type { FormulaComponentLine } from '../types/payroll-formula';

type ItemLine = Omit<PayslipItem, 'id' | 'payslip_id'>;

const round = (v: number): number => Math.round(v);

/** Tinh thue TNCN luy tien tung phan */
export function calculateProgressiveTax(taxableIncome: number, brackets: TaxBracket[]): number {
  if (taxableIncome <= 0) return 0;
  let tax = 0;
  let lower = 0;
  for (const b of brackets) {
    const upper = b.up_to ?? Number.POSITIVE_INFINITY;
    if (taxableIncome <= lower) break;
    const portion = Math.min(taxableIncome, upper) - lower;
    if (portion > 0) tax += portion * b.rate;
    lower = upper;
  }
  return round(tax);
}

/**
 * Tinh phieu luong.
 * @param formulaLines cac thanh phan luong tinh tu cong thuc tu cau hinh (da quy ra so tien).
 *   Bo trong -> ket qua giong het cach tinh truoc khi co engine cong thuc.
 */
export function calculatePayslip(
  input: PayrollCalculationInput,
  config: PayrollConfig,
  formulaLines: FormulaComponentLine[] = [],
): PayrollCalculationResult {
  const items: ItemLine[] = [];
  let order = 0;
  const push = (item_type: ItemLine['item_type'], code: string, name: string, amount: number): void => {
    items.push({ item_type, code, name, amount: round(amount), sort_order: order++ });
  };

  const standardDays = input.standard_work_days > 0 ? input.standard_work_days : 1;
  const rate = input.salary_rate / 100;
  const monthlySalary = input.base_salary * rate;

  // 1. Luong theo ngay cong (gom ngay cong thuc te + nghi phep co luong + nghi le huong luong)
  const paidDays = input.actual_work_days + input.paid_leave_days + input.holiday_days;
  const salaryByWorkdays = round((monthlySalary * paidDays) / standardDays);
  push('earning', 'SALARY', `Lương theo ngày công (${paidDays}/${standardDays})`, salaryByWorkdays);

  // 2. Lam them gio
  const hourly = monthlySalary / standardDays / (config.standard_hours_per_day || 8);
  let overtimePay = 0;
  let overtimeExempt = 0;
  let overtimeHours = 0;
  for (const ot of input.overtime) {
    overtimeHours += ot.hours;
    overtimePay += hourly * ot.hours * ot.multiplier;
    overtimeExempt += hourly * ot.hours * Math.max(0, ot.multiplier - 1);
  }
  overtimePay = round(overtimePay);
  overtimeExempt = round(overtimeExempt);
  if (overtimePay > 0) push('earning', 'OVERTIME', `Lương làm thêm giờ (${overtimeHours} giờ)`, overtimePay);

  // 3. Phu cap
  const workedRatio = Math.min(1, (input.actual_work_days + input.paid_leave_days + input.holiday_days) / standardDays);
  let totalAllowances = 0;
  let taxableAllowances = 0;
  for (const a of input.allowances) {
    const amount = round(a.calculation_type === 'per_workday' ? a.amount * workedRatio : a.amount);
    if (amount <= 0) continue;
    totalAllowances += amount;
    if (a.is_taxable) {
      taxableAllowances += amount;
    } else if (a.tax_exempt_limit > 0) {
      taxableAllowances += Math.max(0, amount - a.tax_exempt_limit);
    }
    push('earning', `ALW_${a.code}`, a.name, amount);
  }

  // 4. Thuong
  const bonus = round(input.bonus);
  if (bonus > 0) push('earning', 'BONUS', 'Thưởng', bonus);

  // 4b. Dieu chinh thu cong: cong them
  let otherEarnings = 0;
  let nonTaxableAdjustments = 0;
  input.adjustments
    .filter((a) => a.adjustment_type === 'earning' && a.amount > 0)
    .forEach((a, i) => {
      const amount = round(a.amount);
      otherEarnings += amount;
      if (!a.is_taxable) nonTaxableAdjustments += amount;
      push('earning', `ADJ_E${i + 1}`, a.is_taxable ? a.name : `${a.name} (không chịu thuế)`, amount);
    });

  // 4c. Thanh phan thu nhap theo cong thuc (engine cong thuc luong)
  let formulaEarnings = 0;
  let formulaNonTaxable = 0;
  let formulaInsurable = 0;
  for (const f of formulaLines) {
    if (f.kind !== 'earning' || f.amount <= 0) continue;
    const amount = round(f.amount);
    formulaEarnings += amount;
    if (!f.is_taxable) formulaNonTaxable += amount;
    if (f.is_insurable) formulaInsurable += amount;
    push('earning', `F_${f.code}`, f.is_taxable ? f.name : `${f.name} (không chịu thuế)`, amount);
  }
  otherEarnings += formulaEarnings;

  const gross = salaryByWorkdays + overtimePay + totalAllowances + bonus + otherEarnings;

  // 5. Bao hiem
  const siHiCap = config.base_salary_reference * config.insurance_cap_multiplier;
  const uiCap = config.regional_min_wage * config.insurance_cap_multiplier;
  // Khoan thu nhap cong thuc danh dau "tinh dong BH" duoc cong vao luong dong BH (neu nhan vien co tham gia BH)
  const insuranceSalary = Math.max(0, input.insurance_salary) + (input.insurance_salary > 0 ? formulaInsurable : 0);
  const siHiBase = Math.min(insuranceSalary, siHiCap);
  const uiBase = Math.min(insuranceSalary, uiCap);

  const social = round(siHiBase * config.employee_si_rate);
  const health = round(siHiBase * config.employee_hi_rate);
  const unemployment = round(uiBase * config.employee_ui_rate);
  // Doan phi: chi doan vien, toi da = he so tran x luong co so
  const unionCap = config.union_fee_cap_multiplier > 0 ? config.base_salary_reference * config.union_fee_cap_multiplier : Infinity;
  const unionFee = input.is_union_member ? round(Math.min(siHiBase * config.union_fee_rate, unionCap)) : 0;
  const erSocial = round(siHiBase * config.employer_si_rate);
  const erHealth = round(siHiBase * config.employer_hi_rate);
  const erUnemployment = round(uiBase * config.employer_ui_rate);
  const erUnion = round(siHiBase * config.employer_union_fee_rate);

  push('deduction', 'BHXH', `BHXH (${config.employee_si_rate * 100}%)`, social);
  push('deduction', 'BHYT', `BHYT (${config.employee_hi_rate * 100}%)`, health);
  push('deduction', 'BHTN', `BHTN (${config.employee_ui_rate * 100}%)`, unemployment);
  if (unionFee > 0) push('deduction', 'UNION', 'Đoàn phí công đoàn', unionFee);

  // 6. Thue TNCN theo phuong phap cua nhan vien
  const nonTaxableAllowances = totalAllowances - taxableAllowances;
  const incomeSubjectToTax = Math.max(0, gross - nonTaxableAllowances - overtimeExempt - nonTaxableAdjustments - formulaNonTaxable);
  let personalDeduction = 0;
  let dependentDeduction = 0;
  let taxableIncome = 0;
  let pit = 0;
  if (input.pit_method === 'progressive') {
    // HDLD tu 3 thang: tru bao hiem + giam tru gia canh, ap bieu luy tien
    personalDeduction = config.personal_deduction;
    dependentDeduction = config.dependent_deduction * input.dependents_count;
    taxableIncome = Math.max(
      0,
      round(incomeSubjectToTax - social - health - unemployment - personalDeduction - dependentDeduction),
    );
    pit = calculateProgressiveTax(taxableIncome, config.tax_brackets);
    if (pit > 0) push('deduction', 'PIT', 'Thuế thu nhập cá nhân (lũy tiến)', pit);
  } else if (input.pit_method === 'flat_10') {
    // Khong HDLD / HD duoi 3 thang: khau tru ty le co dinh tren tong thu nhap, khong giam tru gia canh
    taxableIncome = round(incomeSubjectToTax);
    pit = taxableIncome >= config.flat_tax_threshold ? round(taxableIncome * config.flat_tax_rate) : 0;
    if (pit > 0) push('deduction', 'PIT', `Thuế TNCN khấu trừ ${config.flat_tax_rate * 100}%`, pit);
  } else {
    // Co cam ket 08/CK-TNCN: khong khau tru
    taxableIncome = round(incomeSubjectToTax);
  }
  push('info', 'TAXABLE_INCOME', 'Thu nhập tính thuế', taxableIncome);

  // 7. Khau tru khac
  const penalty = round(input.penalty);
  const advance = round(input.advance);
  if (penalty > 0) push('deduction', 'PENALTY', 'Phạt kỷ luật', penalty);
  if (advance > 0) push('deduction', 'ADVANCE', 'Khấu trừ tạm ứng', advance);
  let other = round(input.other_deductions);
  if (other > 0) push('deduction', 'OTHER', 'Khấu trừ khác', other);
  input.adjustments
    .filter((a) => a.adjustment_type === 'deduction' && a.amount > 0)
    .forEach((a, i) => {
      const amount = round(a.amount);
      other += amount;
      push('deduction', `ADJ_D${i + 1}`, a.name, amount);
    });
  // Thanh phan khau tru theo cong thuc
  let formulaDeductions = 0;
  for (const f of formulaLines) {
    if (f.kind !== 'deduction' || f.amount <= 0) continue;
    const amount = round(f.amount);
    formulaDeductions += amount;
    push('deduction', `F_${f.code}`, f.name, amount);
  }
  other += formulaDeductions;

  push('employer_contribution', 'ER_BHXH', 'BHXH doanh nghiệp đóng', erSocial);
  push('employer_contribution', 'ER_BHYT', 'BHYT doanh nghiệp đóng', erHealth);
  push('employer_contribution', 'ER_BHTN', 'BHTN doanh nghiệp đóng', erUnemployment);
  if (erUnion > 0) push('employer_contribution', 'ER_UNION', 'Kinh phí công đoàn', erUnion);

  const net = gross - social - health - unemployment - unionFee - pit - penalty - advance - other;
  const employerCost = gross + erSocial + erHealth + erUnemployment + erUnion;

  return {
    salary_by_workdays: salaryByWorkdays,
    overtime_pay: overtimePay,
    overtime_tax_exempt: overtimeExempt,
    total_allowances: totalAllowances,
    taxable_allowances: taxableAllowances,
    gross_income: gross,
    insurance_base: siHiBase,
    social_insurance: social,
    health_insurance: health,
    unemployment_insurance: unemployment,
    union_fee: unionFee,
    employer_social_insurance: erSocial,
    employer_health_insurance: erHealth,
    employer_unemployment_insurance: erUnemployment,
    employer_union_fee: erUnion,
    personal_deduction: personalDeduction,
    dependent_deduction: dependentDeduction,
    taxable_income: taxableIncome,
    personal_income_tax: pit,
    other_earnings: otherEarnings,
    other_deductions: other,
    formula_earnings: formulaEarnings,
    formula_deductions: formulaDeductions,
    net_salary: round(net),
    employer_cost: round(employerCost),
    items,
  };
}
