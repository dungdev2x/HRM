import type { DateString, DateTimeString, Timestamps } from './common';

export const CATEGORY_TYPES = ['income', 'expense'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];
export const CATEGORY_TYPE_LABELS: Record<CategoryType, string> = {
  income: 'Thu',
  expense: 'Chi',
};

/** Ban ghi bang expense_categories (danh muc thu/chi) */
export interface ExpenseCategory extends Timestamps {
  id: number;
  code: string;
  name: string;
  category_type: CategoryType;
  description: string | null;
  is_active: boolean;
}

export const EXPENSE_CLAIM_STATUSES = ['pending', 'approved', 'rejected', 'paid'] as const;
export type ExpenseClaimStatus = (typeof EXPENSE_CLAIM_STATUSES)[number];
export const EXPENSE_CLAIM_STATUS_LABELS: Record<ExpenseClaimStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  paid: 'Đã thanh toán',
};

export const CLAIM_PAYMENT_METHODS = ['cash', 'bank_transfer', 'payroll'] as const;
export type ClaimPaymentMethod = (typeof CLAIM_PAYMENT_METHODS)[number];
export const CLAIM_PAYMENT_METHOD_LABELS: Record<ClaimPaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  payroll: 'Trả cùng lương',
};

/** Ban ghi bang expense_claims (de nghi thanh toan / hoan ung chi phi) */
export interface ExpenseClaim extends Timestamps {
  id: number;
  claim_no: string;
  employee_id: number;
  category_id: number;
  title: string;
  amount: number;
  expense_date: DateString;
  description: string | null;
  receipt_url: string | null;
  status: ExpenseClaimStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
  paid_at: DateTimeString | null;
  payment_method: ClaimPaymentMethod | null;
}

export interface ExpenseClaimWithNames extends ExpenseClaim {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  category_name: string;
  approver_name: string | null;
}

export const SALARY_ADVANCE_STATUSES = ['pending', 'approved', 'rejected', 'deducted'] as const;
export type SalaryAdvanceStatus = (typeof SALARY_ADVANCE_STATUSES)[number];
export const SALARY_ADVANCE_STATUS_LABELS: Record<SalaryAdvanceStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  deducted: 'Đã khấu trừ lương',
};

/** Ban ghi bang salary_advances (tam ung luong) */
export interface SalaryAdvance extends Timestamps {
  id: number;
  employee_id: number;
  amount: number;
  request_date: DateString;
  reason: string;
  status: SalaryAdvanceStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
  deducted_period_id: number | null;
}

export interface SalaryAdvanceWithNames extends SalaryAdvance {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  approver_name: string | null;
  period_code: string | null;
}

/** Ban ghi bang department_budgets */
export interface DepartmentBudget extends Timestamps {
  id: number;
  department_id: number;
  category_id: number | null;
  year: number;
  month: number | null;
  amount: number;
  note: string | null;
}

export interface DepartmentBudgetWithUsage extends DepartmentBudget {
  department_name: string;
  category_name: string | null;
  /** Tong chi thuc te trong ky ngan sach */
  spent_amount: number;
  /** Ty le su dung (%) */
  usage_percent: number;
}

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  card: 'Thẻ',
  other: 'Khác',
};

export const TRANSACTION_REFERENCE_TYPES = ['payroll', 'expense_claim', 'salary_advance', 'manual'] as const;
export type TransactionReferenceType = (typeof TRANSACTION_REFERENCE_TYPES)[number];
export const TRANSACTION_REFERENCE_TYPE_LABELS: Record<TransactionReferenceType, string> = {
  payroll: 'Chi lương',
  expense_claim: 'Thanh toán chi phí',
  salary_advance: 'Tạm ứng lương',
  manual: 'Nhập tay',
};

/** Ban ghi bang finance_transactions (so thu chi) */
export interface FinanceTransaction extends Timestamps {
  id: number;
  transaction_no: string;
  transaction_type: CategoryType;
  category_id: number | null;
  department_id: number | null;
  employee_id: number | null;
  amount: number;
  transaction_date: DateString;
  payment_method: PaymentMethod;
  description: string | null;
  reference_type: TransactionReferenceType;
  reference_id: number | null;
  created_by: number | null;
}

export interface FinanceTransactionWithNames extends FinanceTransaction {
  category_name: string | null;
  department_name: string | null;
  employee_name: string | null;
  creator_name: string | null;
}

/** Bao cao tai chinh tong hop */
export interface FinanceSummary {
  total_income: number;
  total_expense: number;
  balance: number;
  by_category: { category_name: string; transaction_type: CategoryType; total: number }[];
  by_month: { month: string; income: number; expense: number }[];
}

/** Du lieu tong quan trang /finance */
export interface FinanceOverview extends FinanceSummary {
  year: number;
  payroll_expense: number;
  pending_claims_count: number;
  pending_claims_amount: number;
  pending_advances_count: number;
  by_department: { department_name: string; total: number }[];
}
