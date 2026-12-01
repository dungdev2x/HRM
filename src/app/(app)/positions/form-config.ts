import type { FormSection } from '@/components/ui/EntityForm';
import { POSITION_LEVEL_LABELS, type SelectOption } from '@/types';

export const POSITION_LEVEL_OPTIONS: SelectOption[] = Object.entries(POSITION_LEVEL_LABELS).map(([value, label]) => ({
  value: Number(value),
  label: `${value} - ${label}`,
}));

export function positionFormSections(departments: SelectOption[]): FormSection[] {
  return [
    {
      title: 'Thông tin chức vụ',
      fields: [
        { name: 'code', label: 'Mã chức vụ', type: 'text', required: true, placeholder: 'VD: DEV-SR' },
        { name: 'name', label: 'Tên chức vụ', type: 'text', required: true },
        { name: 'department_id', label: 'Thuộc phòng ban', type: 'select', options: departments, helpText: 'Để trống nếu dùng chung' },
        { name: 'level', label: 'Cấp bậc', type: 'select', required: true, options: POSITION_LEVEL_OPTIONS },
        { name: 'min_salary', label: 'Khung lương tối thiểu', type: 'money' },
        { name: 'max_salary', label: 'Khung lương tối đa', type: 'money' },
        { name: 'description', label: 'Mô tả công việc', type: 'textarea' },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
      ],
    },
  ];
}
