import type { FormSection } from '@/components/ui/EntityForm';
import { toOptions, type SelectOption } from '@/types';
import { ALLOWANCE_CALCULATION_TYPE_LABELS, DISCIPLINE_LEVEL_LABELS, REWARD_TYPE_LABELS } from '@/types/payroll';

export function payrollPeriodFormSections(years: SelectOption[], months: SelectOption[]): FormSection[] {
  return [
    {
      fields: [
        { name: 'year', label: 'Năm', type: 'select', required: true, options: years },
        { name: 'month', label: 'Tháng', type: 'select', required: true, options: months },
        {
          name: 'standard_work_days',
          label: 'Số ngày công chuẩn',
          type: 'number',
          step: 0.5,
          min: 1,
          max: 31,
          helpText: 'Để trống để tự tính theo lịch làm việc và ngày lễ',
        },
        { name: 'payment_date', label: 'Ngày trả lương dự kiến', type: 'date' },
        { name: 'note', label: 'Ghi chú', type: 'text', colSpan: 2 },
      ],
    },
  ];
}

export function payrollPeriodEditSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'standard_work_days', label: 'Số ngày công chuẩn', type: 'number', step: 0.5, min: 1, max: 31, required: true },
        { name: 'payment_date', label: 'Ngày trả lương dự kiến', type: 'date' },
        { name: 'note', label: 'Ghi chú', type: 'text', colSpan: 2 },
      ],
    },
  ];
}

export function allowanceTypeFormSections(): FormSection[] {
  return [
    {
      title: 'Thông tin phụ cấp',
      fields: [
        { name: 'code', label: 'Mã phụ cấp', type: 'text', required: true, placeholder: 'VD: LUNCH' },
        { name: 'name', label: 'Tên phụ cấp', type: 'text', required: true },
        { name: 'calculation_type', label: 'Cách tính', type: 'select', required: true, options: toOptions(ALLOWANCE_CALCULATION_TYPE_LABELS) },
        { name: 'default_amount', label: 'Mức mặc định (VNĐ)', type: 'money' },
        {
          name: 'tax_exempt_limit',
          label: 'Mức miễn thuế tối đa / tháng (VNĐ)',
          type: 'money',
          helpText: 'Áp dụng khi phụ cấp không chịu thuế toàn bộ; phần vượt mức sẽ bị tính thuế',
        },
        { name: 'description', label: 'Mô tả', type: 'text' },
        { name: 'is_taxable', label: 'Chịu thuế TNCN toàn bộ', type: 'checkbox' },
        { name: 'is_insurable', label: 'Tính vào lương đóng bảo hiểm', type: 'checkbox' },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
      ],
    },
  ];
}

export function employeeAllowanceFormSections(employees: SelectOption[], types: SelectOption[]): FormSection[] {
  return [
    {
      fields: [
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees },
        { name: 'allowance_type_id', label: 'Loại phụ cấp', type: 'select', required: true, options: types },
        { name: 'amount', label: 'Số tiền / tháng (VNĐ)', type: 'money', required: true },
        { name: 'effective_from', label: 'Hiệu lực từ', type: 'date', required: true },
        { name: 'effective_to', label: 'Hiệu lực đến', type: 'date', helpText: 'Để trống nếu không thời hạn' },
        { name: 'note', label: 'Ghi chú', type: 'text' },
      ],
    },
  ];
}

export function rewardFormSections(employees: SelectOption[]): FormSection[] {
  return [
    {
      title: 'Quyết định',
      fields: [
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees },
        { name: 'record_type', label: 'Loại', type: 'select', required: true, options: toOptions(REWARD_TYPE_LABELS) },
        { name: 'title', label: 'Tiêu đề', type: 'text', required: true, colSpan: 2 },
        { name: 'decision_no', label: 'Số quyết định', type: 'text' },
        { name: 'decision_date', label: 'Ngày quyết định', type: 'date', required: true },
        {
          name: 'discipline_level',
          label: 'Hình thức kỷ luật',
          type: 'select',
          options: toOptions(DISCIPLINE_LEVEL_LABELS),
          helpText: 'Chỉ áp dụng với quyết định kỷ luật',
        },
        { name: 'amount', label: 'Số tiền thưởng / phạt (VNĐ)', type: 'money' },
        { name: 'reason', label: 'Lý do / nội dung', type: 'textarea' },
        {
          name: 'include_in_payroll',
          label: 'Tính vào bảng lương (cộng thưởng / trừ phạt trong kỳ lương của ngày quyết định)',
          type: 'checkbox',
          colSpan: 2,
        },
      ],
    },
  ];
}
