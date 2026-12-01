import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculatePayslip, calculateProgressiveTax } from '../src/lib/payroll-calculator';
import { baseInput, defaultPayrollConfig } from './helpers';

const cfg = defaultPayrollConfig();

describe('calculateProgressiveTax', () => {
  it('tinh luy tien tung phan', () => {
    assert.equal(calculateProgressiveTax(0, cfg.tax_brackets), 0);
    assert.equal(calculateProgressiveTax(10_000_000, cfg.tax_brackets), 500_000);
    // 10tr * 5% + 1,35tr * 10%
    assert.equal(calculateProgressiveTax(11_350_000, cfg.tax_brackets), 635_000);
    // 10*5% + 20*10% + 30*20% + 40*30% + 20*35% (trieu)
    assert.equal(calculateProgressiveTax(120_000_000, cfg.tax_brackets), 500_000 + 2_000_000 + 6_000_000 + 12_000_000 + 7_000_000);
  });
});

describe('calculatePayslip - luy tien', () => {
  it('luong 30tr, khong nguoi phu thuoc', () => {
    const r = calculatePayslip(baseInput(), cfg);
    assert.equal(r.gross_income, 30_000_000);
    assert.equal(r.social_insurance, 2_400_000);
    assert.equal(r.health_insurance, 450_000);
    assert.equal(r.unemployment_insurance, 300_000);
    assert.equal(r.taxable_income, 11_350_000);
    assert.equal(r.personal_income_tax, 635_000);
    assert.equal(r.net_salary, 30_000_000 - 3_150_000 - 635_000);
  });

  it('giam tru nguoi phu thuoc', () => {
    const r = calculatePayslip(baseInput({ dependents_count: 1 }), cfg);
    assert.equal(r.dependent_deduction, cfg.dependent_deduction);
    assert.equal(r.taxable_income, 11_350_000 - cfg.dependent_deduction);
  });

  it('tran dong bao hiem (20 x luong co so cho BHXH/BHYT)', () => {
    const r = calculatePayslip(baseInput({ base_salary: 100_000_000, insurance_salary: 100_000_000 }), cfg);
    const cap = cfg.base_salary_reference * cfg.insurance_cap_multiplier;
    assert.equal(r.insurance_base, cap);
    assert.equal(r.social_insurance, Math.round(cap * cfg.employee_si_rate));
    assert.equal(r.unemployment_insurance, Math.round(Math.min(100_000_000, cfg.regional_min_wage * 20) * cfg.employee_ui_rate));
  });

  it('phan chenh lech OT duoc mien thue', () => {
    const r = calculatePayslip(baseInput({ overtime: [{ hours: 10, multiplier: 1.5 }] }), cfg);
    const hourly = 30_000_000 / 22 / 8;
    assert.equal(r.overtime_pay, Math.round(hourly * 10 * 1.5));
    assert.equal(r.overtime_tax_exempt, Math.round(hourly * 10 * 0.5));
    // Thu nhap chiu thue chi tang phan 100% cua OT
    const plain = calculatePayslip(baseInput(), cfg);
    assert.equal(r.taxable_income - plain.taxable_income, Math.round(hourly * 10));
  });

  it('luong theo ngay cong khi nghi khong luong', () => {
    const r = calculatePayslip(baseInput({ actual_work_days: 20, unpaid_leave_days: 2 }), cfg);
    assert.equal(r.salary_by_workdays, Math.round((30_000_000 * 20) / 22));
  });
});

describe('calculatePayslip - doan phi', () => {
  it('khong phai doan vien thi khong thu', () => {
    assert.equal(calculatePayslip(baseInput(), cfg).union_fee, 0);
  });
  it('doan vien: 1% luong dong BH nhung khong qua tran (10% luong co so)', () => {
    const small = calculatePayslip(baseInput({ base_salary: 15_000_000, insurance_salary: 15_000_000, is_union_member: true }), cfg);
    assert.equal(small.union_fee, 150_000);
    const big = calculatePayslip(baseInput({ is_union_member: true }), cfg);
    assert.equal(big.union_fee, cfg.base_salary_reference * cfg.union_fee_cap_multiplier);
  });
});

describe('calculatePayslip - khau tru co dinh 10% / khong khau tru', () => {
  it('flat_10: 10% tren tong thu nhap, khong giam tru gia canh', () => {
    const r = calculatePayslip(baseInput({ base_salary: 9_000_000, insurance_salary: 0, pit_method: 'flat_10', dependents_count: 2 }), cfg);
    assert.equal(r.personal_deduction, 0);
    assert.equal(r.dependent_deduction, 0);
    assert.equal(r.personal_income_tax, 900_000);
    assert.equal(r.net_salary, 8_100_000);
  });
  it('flat_10: duoi nguong 2 trieu thi khong khau tru', () => {
    const r = calculatePayslip(baseInput({ base_salary: 1_500_000, insurance_salary: 0, pit_method: 'flat_10' }), cfg);
    assert.equal(r.personal_income_tax, 0);
  });
  it('none: co cam ket 08 thi khong khau tru', () => {
    const r = calculatePayslip(baseInput({ base_salary: 9_000_000, insurance_salary: 0, pit_method: 'none' }), cfg);
    assert.equal(r.personal_income_tax, 0);
    assert.equal(r.net_salary, 9_000_000);
  });
});

describe('calculatePayslip - dieu chinh thu cong', () => {
  it('cong them chiu thue / khong chiu thue va khau tru', () => {
    const r = calculatePayslip(
      baseInput({
        adjustments: [
          { adjustment_type: 'earning', name: 'Truy lĩnh', amount: 2_000_000, is_taxable: true },
          { adjustment_type: 'earning', name: 'Hỗ trợ', amount: 1_000_000, is_taxable: false },
          { adjustment_type: 'deduction', name: 'Đồng phục', amount: 500_000, is_taxable: false },
        ],
      }),
      cfg,
    );
    assert.equal(r.gross_income, 33_000_000);
    assert.equal(r.other_earnings, 3_000_000);
    assert.equal(r.other_deductions, 500_000);
    assert.equal(r.taxable_income, 13_350_000);
    assert.equal(r.personal_income_tax, 835_000);
    assert.equal(r.net_salary, 33_000_000 - 3_150_000 - 835_000 - 500_000);
  });
});
