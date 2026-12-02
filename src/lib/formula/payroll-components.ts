/**
 * Cau noi giua engine cong thuc va bo tinh luong:
 * - quy tac chuyen gia tri cong thuc thanh so tien tren phieu luong
 * - dong goi ket qua kiem tra cho giao dien / API
 */
import type {
  FormulaComponentKind,
  FormulaComponentLine,
  FormulaValidationResult,
  PayrollFormulaComponent,
} from '../../types/payroll-formula';
import type { CompileResult, EvaluationResult } from './engine';
import { compileFormulaSet } from './engine';
import { PAYROLL_VARIABLE_CODES } from './payroll-variables';

/**
 * So tien thuc te ap vao phieu luong:
 * - earning: lam tron den dong, gia tri am tinh bang 0
 * - deduction: lam tron den dong, lay gia tri tuyet doi (cho phep viet so am cho khoan phat)
 * - info: giu nguyen 4 chu so thap phan (co the la ty le, he so...)
 */
export function componentAmount(kind: FormulaComponentKind, value: number): number {
  if (kind === 'earning') return Math.max(0, Math.round(value));
  if (kind === 'deduction') return Math.abs(Math.round(value));
  return Math.round(value * 10_000) / 10_000;
}

type ComponentMeta = Pick<PayrollFormulaComponent, 'code' | 'name' | 'kind' | 'formula' | 'is_taxable' | 'is_insurable' | 'is_active'>;

/** Bien dich bo thanh phan luong voi danh muc bien luong co san */
export function compilePayrollComponents(components: ComponentMeta[]): CompileResult {
  return compileFormulaSet(components, PAYROLL_VARIABLE_CODES);
}

/** Chuyen ket qua tinh thanh cac dong dua vao payroll-calculator (bo qua info va so tien = 0) */
export function toComponentLines(components: ComponentMeta[], evaluation: EvaluationResult): FormulaComponentLine[] {
  const lines: FormulaComponentLine[] = [];
  for (const step of evaluation.steps) {
    if (step.value === null) continue;
    const c = components.find((x) => x.code === step.code);
    if (!c || c.kind === 'info') continue;
    const amount = componentAmount(c.kind, step.value);
    if (amount === 0) continue;
    lines.push({ code: c.code, name: c.name, kind: c.kind, amount, is_taxable: c.is_taxable, is_insurable: c.is_insurable });
  }
  return lines;
}

/** Dong goi ket qua bien dich thanh dang JSON gon cho API / giao dien */
export function toValidationResult(compiled: CompileResult): FormulaValidationResult {
  return {
    ok: compiled.ok,
    order: compiled.order,
    cycle: compiled.cycle,
    setErrors: compiled.setErrors,
    issues: compiled.components
      .filter((c) => c.error)
      .map((c) => ({ code: c.code, ...c.error! })),
    dependencies: Object.fromEntries(compiled.components.map((c) => [c.code, { variables: c.variables, components: c.components }])),
  };
}
