import type { FormSection } from '@/components/ui/EntityForm';
import { monthOptions, yearOptions } from '@/services/lookup.service';
import {
  CATEGORY_TYPE_LABELS,
  CLAIM_PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS,
  toOptions,
  type SelectOption,
} from '@/types';

export function expenseCategorySections(): FormSection[] {
  return [
    {
      title: 'Danh mục thu chi',
      fields: [
        { name: 'code', label: 'Mã danh mục', type: 'text', required: true, placeholder: 'VD: TRAVEL' },
        { name: 'name', label: 'Tên danh mục', type: 'text', required: true },
        { name: 'category_type', label: 'Loại', type: 'select', required: true, options: toOptions(CATEGORY_TYPE_LABELS) },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
        { name: 'description', label: 'Mô tả', type: 'textarea' },
      ],
    },
  ];
}

export interface ClaimFormOptions {
  categories: SelectOption[];
  /** Chi truyen khi nguoi dung duoc tao thay nhan vien khac */
  employees?: SelectOption[];
}

export function expenseClaimSections(opts: ClaimFormOptions): FormSection[] {
  return [
    {
      title: 'Thông tin đề nghị thanh toán',
      fields: [
        ...(opts.employees
          ? [
              {
                name: 'employee_id',
                label: 'Nhân viên (bỏ trống nếu là bạn)',
                type: 'select' as const,
                options: opts.employees,
                colSpan: 2 as const,
              },
            ]
          : []),
        { name: 'title', label: 'Tiêu đề', type: 'text', required: true, colSpan: 2 },
        { name: 'category_id', label: 'Danh mục chi phí', type: 'select', required: true, options: opts.categories },
        { name: 'amount', label: 'Số tiền (VND)', type: 'money', required: true },
        { name: 'expense_date', label: 'Ngày phát sinh', type: 'date', required: true },
        { name: 'receipt_url', label: 'Hóa đơn, chứng từ', type: 'file', helpText: 'PDF, ảnh hoặc file nén, tối đa 10MB' },
        { name: 'description', label: 'Diễn giải', type: 'textarea', rows: 4 },
      ],
    },
  ];
}

export function payClaimSections(): FormSection[] {
  return [
    {
      fields: [
        {
          name: 'payment_method',
          label: 'Hình thức thanh toán',
          type: 'select',
          required: true,
          options: toOptions(CLAIM_PAYMENT_METHOD_LABELS),
        },
      ],
    },
  ];
}

export function salaryAdvanceSections(opts: { employees?: SelectOption[]; maxHint: string }): FormSection[] {
  return [
    {
      title: 'Đề nghị tạm ứng lương',
      fields: [
        ...(opts.employees
          ? [
              {
                name: 'employee_id',
                label: 'Nhân viên (bỏ trống nếu là bạn)',
                type: 'select' as const,
                options: opts.employees,
                colSpan: 2 as const,
              },
            ]
          : []),
        { name: 'amount', label: 'Số tiền tạm ứng (VND)', type: 'money', required: true, helpText: opts.maxHint },
        { name: 'request_date', label: 'Ngày đề nghị', type: 'date', required: true },
        { name: 'reason', label: 'Lý do', type: 'textarea', required: true },
      ],
    },
  ];
}

export function budgetSections(opts: { departments: SelectOption[]; categories: SelectOption[] }): FormSection[] {
  return [
    {
      title: 'Ngân sách phòng ban',
      fields: [
        { name: 'department_id', label: 'Phòng ban', type: 'select', required: true, options: opts.departments },
        {
          name: 'category_id',
          label: 'Danh mục chi',
          type: 'select',
          options: opts.categories,
          helpText: 'Bỏ trống để áp dụng cho mọi khoản chi của phòng ban',
        },
        { name: 'year', label: 'Năm', type: 'select', required: true, options: yearOptions() },
        { name: 'month', label: 'Tháng', type: 'select', options: monthOptions(), helpText: 'Bỏ trống nếu là ngân sách cả năm' },
        { name: 'amount', label: 'Ngân sách (VND)', type: 'money', required: true },
        { name: 'note', label: 'Ghi chú', type: 'text' },
      ],
    },
  ];
}

export function transactionSections(opts: {
  categories: SelectOption[];
  departments: SelectOption[];
  employees: SelectOption[];
}): FormSection[] {
  return [
    {
      title: 'Giao dịch thu chi',
      fields: [
        { name: 'transaction_type', label: 'Loại giao dịch', type: 'select', required: true, options: toOptions(CATEGORY_TYPE_LABELS) },
        { name: 'transaction_date', label: 'Ngày giao dịch', type: 'date', required: true },
        { name: 'amount', label: 'Số tiền (VND)', type: 'money', required: true },
        { name: 'payment_method', label: 'Phương thức', type: 'select', required: true, options: toOptions(PAYMENT_METHOD_LABELS) },
        { name: 'category_id', label: 'Danh mục', type: 'select', options: opts.categories },
        { name: 'department_id', label: 'Phòng ban', type: 'select', options: opts.departments },
        { name: 'employee_id', label: 'Nhân viên liên quan', type: 'select', options: opts.employees },
        { name: 'description', label: 'Diễn giải', type: 'textarea' },
      ],
    },
  ];
}
