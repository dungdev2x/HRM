import 'server-only';
import { query } from '@/lib/db';
import { calculateProgressiveTax } from '@/lib/payroll-calculator';
import type { InsuranceChangeRow, TaxBracket, TaxFinalizationRow } from '@/types/payroll';
import { getPayrollConfig } from './settings.service';

/**
 * Bao cao luong cuoi nam / BHXH (THAM KHAO, khong phai bieu mau chinh thuc cua co quan thue / BHXH).
 */

// ------------------------------------------------------------
// Quyet toan thue TNCN nam
// ------------------------------------------------------------

interface TaxAggRow {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  tax_code: string | null;
  months: number;
  total_income: number;
  taxable_monthly_sum: number;
  personal_sum: number;
  dependent_sum: number;
  insurance: number;
  tax_withheld: number;
}

/** Bieu thue nam = bieu thang x 12 */
function annualBrackets(monthly: TaxBracket[]): TaxBracket[] {
  return monthly.map((b) => ({ up_to: b.up_to === null ? null : b.up_to * 12, rate: b.rate }));
}

/**
 * Quyet toan thue TNCN tu tien luong, tien cong theo nam (chi nhan vien tinh thue luy tien).
 * - Thu nhap chiu thue = tong (thu nhap tinh thue thang + giam tru + bao hiem) cua cac phieu luong
 * - Giam tru ban than ca nam = muc thang x 12; giam tru nguoi phu thuoc = tong cac thang da giam tru
 * - Thue phai nop = bieu luy tien nam; chenh lech = phai nop - da khau tru
 */
export async function getTaxFinalization(year: number): Promise<TaxFinalizationRow[]> {
  const config = await getPayrollConfig();
  const rows = await query<TaxAggRow>(
    `SELECT e.id AS employee_id, e.employee_code, e.full_name AS employee_name, e.tax_code,
       COUNT(*) AS months,
       SUM(ps.gross_income) AS total_income,
       SUM(ps.taxable_income) AS taxable_monthly_sum,
       SUM(ps.personal_deduction) AS personal_sum,
       SUM(ps.dependent_deduction) AS dependent_sum,
       SUM(ps.social_insurance + ps.health_insurance + ps.unemployment_insurance) AS insurance,
       SUM(ps.personal_income_tax) AS tax_withheld
     FROM payslips ps
     JOIN payroll_periods pp ON pp.id = ps.payroll_period_id
     JOIN employees e ON e.id = ps.employee_id
     WHERE pp.year = ? AND pp.status IN ('approved','paid') AND ps.pit_method = 'progressive'
     GROUP BY e.id, e.employee_code, e.full_name, e.tax_code
     ORDER BY e.employee_code`,
    [year],
  );
  const brackets = annualBrackets(config.tax_brackets);
  return rows.map((r) => {
    const insurance = Number(r.insurance);
    const dependent = Number(r.dependent_sum);
    // Thu nhap chiu thue (sau mien) da tru bao hiem / giam tru o tung thang -> cong lai de tinh theo nam
    const assessable = Number(r.taxable_monthly_sum) + Number(r.personal_sum) + dependent + insurance;
    const personal = config.personal_deduction * 12;
    const annualTaxable = Math.max(0, Math.round(assessable - insurance - personal - dependent));
    const due = calculateProgressiveTax(annualTaxable, brackets);
    const withheld = Number(r.tax_withheld);
    return {
      employee_id: r.employee_id,
      employee_code: r.employee_code,
      employee_name: r.employee_name,
      tax_code: r.tax_code,
      months: Number(r.months),
      total_income: Number(r.total_income),
      assessable_income: Math.round(assessable),
      insurance,
      personal_deduction: personal,
      dependent_deduction: dependent,
      annual_taxable_income: annualTaxable,
      tax_due: due,
      tax_withheld: withheld,
      difference: due - withheld,
    };
  });
}

// ------------------------------------------------------------
// Bao cao tang / giam lao dong dong BHXH (giong D02-LT)
// ------------------------------------------------------------

/** Nhan vien thuoc dien dong BHXH (loai tru thuc tap, cong tac vien) */
const INSURED = "e.deleted_at IS NULL AND e.employment_type NOT IN ('intern','contractor')";

export async function getInsuranceChanges(year: number, month: number): Promise<InsuranceChangeRow[]> {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const base = `e.id AS employee_id, e.employee_code, e.full_name AS employee_name, e.social_insurance_no, d.name AS department_name`;
  const from = 'FROM employees e LEFT JOIN departments d ON d.id = e.department_id';

  const [hires, leavers, unpaid, adjusts] = await Promise.all([
    query<Omit<InsuranceChangeRow, 'change_type' | 'reason' | 'old_salary'>>(
      `SELECT ${base}, e.hire_date AS effective_date, COALESCE(e.insurance_salary, e.base_salary) AS new_salary
       ${from} WHERE ${INSURED} AND e.hire_date BETWEEN ? AND ?`,
      [start, endDate],
    ),
    query<Omit<InsuranceChangeRow, 'change_type' | 'reason' | 'new_salary'>>(
      `SELECT ${base}, e.termination_date AS effective_date, COALESCE(e.insurance_salary, e.base_salary) AS old_salary
       ${from} WHERE ${INSURED} AND e.termination_date BETWEEN ? AND ?`,
      [start, endDate],
    ),
    query<Omit<InsuranceChangeRow, 'change_type' | 'reason' | 'new_salary'> & { days: number }>(
      `SELECT ${base}, MIN(lr.start_date) AS effective_date, COALESCE(e.insurance_salary, e.base_salary) AS old_salary,
         SUM(lr.total_days) AS days
       ${from}
       JOIN leave_requests lr ON lr.employee_id = e.id AND lr.status = 'approved'
       JOIN leave_types lt ON lt.id = lr.leave_type_id AND lt.is_paid = 0
       WHERE ${INSURED} AND lr.start_date BETWEEN ? AND ?
       GROUP BY e.id, e.employee_code, e.full_name, e.social_insurance_no, d.name, e.insurance_salary, e.base_salary
       HAVING SUM(lr.total_days) >= 14`,
      [start, endDate],
    ),
    query<Omit<InsuranceChangeRow, 'change_type' | 'reason'> & { change: string }>(
      `SELECT ${base}, h.effective_date, h.old_salary, h.new_salary, h.change_type AS \`change\`
       ${from} JOIN employee_job_histories h ON h.employee_id = e.id
       WHERE ${INSURED} AND h.change_type IN ('salary_change','promotion','demotion')
         AND h.effective_date BETWEEN ? AND ? AND h.old_salary IS NOT NULL AND h.new_salary IS NOT NULL
         AND h.old_salary <> h.new_salary
       ORDER BY h.effective_date`,
      [start, endDate],
    ),
  ]);

  const rows: InsuranceChangeRow[] = [
    ...hires.map((r) => ({ ...r, change_type: 'increase' as const, reason: 'Tuyển mới', old_salary: null, new_salary: Number(r.new_salary) })),
    ...leavers.map((r) => ({
      ...r,
      change_type: 'decrease' as const,
      reason: 'Nghỉ việc',
      old_salary: Number(r.old_salary),
      new_salary: null,
    })),
    ...unpaid.map(({ days, ...r }) => ({
      ...r,
      change_type: 'decrease' as const,
      reason: `Nghỉ không lương ${Number(days)} ngày (từ 14 ngày)`,
      old_salary: Number(r.old_salary),
      new_salary: null,
    })),
    ...adjusts.map(({ change, ...r }) => ({
      ...r,
      change_type: 'adjust' as const,
      reason: change === 'promotion' ? 'Thăng chức' : change === 'demotion' ? 'Giảm chức' : 'Điều chỉnh lương',
      old_salary: Number(r.old_salary),
      new_salary: Number(r.new_salary),
    })),
  ];
  const order = { increase: 0, decrease: 1, adjust: 2 } as const;
  return rows.sort((a, b) => order[a.change_type] - order[b.change_type] || a.effective_date.localeCompare(b.effective_date));
}
