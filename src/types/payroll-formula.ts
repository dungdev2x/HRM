/**
 * Kieu du lieu cho engine cong thuc luong (phien ban cong thuc, thanh phan, gia tri tren phieu luong).
 */
import type { DateString, Timestamps } from './common';

export const FORMULA_COMPONENT_KINDS = ['earning', 'deduction', 'info'] as const;
export type FormulaComponentKind = (typeof FORMULA_COMPONENT_KINDS)[number];
export const FORMULA_COMPONENT_KIND_LABELS: Record<FormulaComponentKind, string> = {
  earning: 'Thu nhập',
  deduction: 'Khấu trừ',
  info: 'Chỉ hiển thị',
};
export const FORMULA_COMPONENT_KIND_HINTS: Record<FormulaComponentKind, string> = {
  earning: 'Cộng vào tổng thu nhập. Giá trị âm được tính bằng 0.',
  deduction: 'Trừ vào thực lĩnh, lấy theo giá trị tuyệt đối (viết -200000 hay 200000 đều trừ 200.000 ₫).',
  info: 'Chỉ tính và lưu để tham khảo / làm biến trung gian, không ảnh hưởng tiền lương.',
};

/** Ban ghi bang payroll_formula_versions */
export interface PayrollFormulaVersion extends Timestamps {
  id: number;
  name: string;
  effective_from: DateString;
  note: string | null;
  created_by: number | null;
}

export interface PayrollFormulaVersionWithStats extends PayrollFormulaVersion {
  creator_name: string | null;
  component_count: number;
  active_count: number;
  /** So ky luong dang gan phien ban nay */
  period_count: number;
  /** So ky luong da duyet / chi tra dung phien ban nay -> phien ban bi khoa, khong sua duoc */
  locked_period_count: number;
}

/** Ban ghi bang payroll_formula_components */
export interface PayrollFormulaComponent extends Timestamps {
  id: number;
  version_id: number;
  code: string;
  name: string;
  kind: FormulaComponentKind;
  formula: string;
  is_taxable: boolean;
  is_insurable: boolean;
  sort_order: number;
  is_active: boolean;
  description: string | null;
}

/** Ban ghi bang payslip_component_values (anh chup gia tri thanh phan tren phieu luong) */
export interface PayslipComponentValue {
  id: number;
  payslip_id: number;
  component_code: string;
  component_name: string;
  kind: FormulaComponentKind;
  formula: string;
  /** Gia tri tinh duoc tu cong thuc (chua chuan hoa) */
  value: number;
  /** So tien thuc te ap vao phieu luong (da lam tron, da chuan hoa dau) */
  amount: number;
  sort_order: number;
}

/** Dong thanh phan cong thuc dua vao ham tinh luong (payroll-calculator) */
export interface FormulaComponentLine {
  code: string;
  name: string;
  kind: FormulaComponentKind;
  /** So tien da chuan hoa (>= 0, da lam tron) */
  amount: number;
  is_taxable: boolean;
  is_insurable: boolean;
}

/** Loi cua 1 cong thuc tra ve giao dien (vi tri tinh tu 0) */
export interface FormulaIssue {
  code: string;
  message: string;
  start: number;
  end: number;
  kind: 'syntax' | 'reference' | 'runtime';
}

/** Ket qua kiem tra bo cong thuc */
export interface FormulaValidationResult {
  ok: boolean;
  /** Thu tu tinh */
  order: string[];
  cycle: string[] | null;
  issues: FormulaIssue[];
  setErrors: string[];
  /** Phu thuoc truc tiep cua tung thanh phan */
  dependencies: Record<string, { variables: string[]; components: string[] }>;
}

/** 1 buoc trong bang chay thu */
export interface FormulaPreviewStep {
  code: string;
  name: string;
  kind: FormulaComponentKind;
  formula: string;
  value: number | null;
  amount: number | null;
  inputs: Record<string, number>;
  error: FormulaIssue | null;
}

export interface FormulaPreviewResult {
  employee: { id: number; code: string; name: string };
  period: { id: number; code: string; name: string };
  version: { id: number; name: string } | null;
  variables: { code: string; label: string; value: number }[];
  steps: FormulaPreviewStep[];
  /** So lieu phieu luong truoc va sau khi ap thanh phan cong thuc */
  totals: {
    gross_before: number;
    gross_after: number;
    net_before: number;
    net_after: number;
    pit_before: number;
    pit_after: number;
  };
}
