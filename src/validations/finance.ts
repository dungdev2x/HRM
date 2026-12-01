import { z } from 'zod';
import {
  bool,
  optionalId,
  optionalString,
  requiredDate,
  requiredId,
  requiredString,
} from '@/lib/validation';
import { CATEGORY_TYPES, CLAIM_PAYMENT_METHODS, PAYMENT_METHODS } from '@/types';

const positiveAmount = (label = 'Số tiền') =>
  z.coerce.number({ error: `${label} phải là số` }).positive(`${label} phải lớn hơn 0`);

export const expenseCategorySchema = z.object({
  code: requiredString('Mã danh mục', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên danh mục', 150),
  category_type: z.enum(CATEGORY_TYPES, { error: 'Loại danh mục không hợp lệ' }),
  description: optionalString(255),
  is_active: bool(),
});
export type ExpenseCategoryInput = z.infer<typeof expenseCategorySchema>;

export const expenseClaimSchema = z.object({
  /** HR/ke toan co the tao thay nhan vien; bo trong = chinh minh */
  employee_id: optionalId(),
  category_id: requiredId('Danh mục chi phí'),
  title: requiredString('Tiêu đề', 255),
  amount: positiveAmount(),
  expense_date: requiredDate('Ngày chi'),
  description: optionalString(5000),
  receipt_url: optionalString(500),
});
export type ExpenseClaimInput = z.infer<typeof expenseClaimSchema>;

export const payClaimSchema = z.object({
  payment_method: z.enum(CLAIM_PAYMENT_METHODS, { error: 'Vui lòng chọn hình thức thanh toán' }),
});
export type PayClaimInput = z.infer<typeof payClaimSchema>;

export const salaryAdvanceSchema = z.object({
  employee_id: optionalId(),
  amount: positiveAmount('Số tiền tạm ứng'),
  request_date: requiredDate('Ngày đề nghị'),
  reason: requiredString('Lý do', 500),
});
export type SalaryAdvanceInput = z.infer<typeof salaryAdvanceSchema>;

export const departmentBudgetSchema = z.object({
  department_id: requiredId('Phòng ban'),
  category_id: optionalId(),
  year: z.coerce.number({ error: 'Năm là bắt buộc' }).int().min(2000, 'Năm không hợp lệ').max(2100, 'Năm không hợp lệ'),
  month: z
    .union([z.coerce.number().int().min(1, 'Tháng không hợp lệ').max(12, 'Tháng không hợp lệ'), z.null(), z.undefined(), z.literal('')]).optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  amount: positiveAmount('Ngân sách'),
  note: optionalString(255),
});
export type DepartmentBudgetInput = z.infer<typeof departmentBudgetSchema>;

export const financeTransactionSchema = z.object({
  transaction_type: z.enum(CATEGORY_TYPES, { error: 'Vui lòng chọn loại thu/chi' }),
  category_id: optionalId(),
  department_id: optionalId(),
  employee_id: optionalId(),
  amount: positiveAmount(),
  transaction_date: requiredDate('Ngày giao dịch'),
  payment_method: z.enum(PAYMENT_METHODS, { error: 'Vui lòng chọn phương thức thanh toán' }),
  description: optionalString(500),
});
export type FinanceTransactionInput = z.infer<typeof financeTransactionSchema>;
