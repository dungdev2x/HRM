import type { FormSection } from '@/components/ui/EntityForm';
import type { SelectOption } from '@/types';

export interface DepartmentFormOptions {
  departments: SelectOption[];
  employees: SelectOption[];
}

export function departmentFormSections(opts: DepartmentFormOptions): FormSection[] {
  return [
    {
      title: 'Thông tin phòng ban',
      fields: [
        { name: 'code', label: 'Mã phòng ban', type: 'text', required: true, placeholder: 'VD: IT' },
        { name: 'name', label: 'Tên phòng ban', type: 'text', required: true },
        { name: 'parent_id', label: 'Phòng ban cha', type: 'select', options: opts.departments },
        { name: 'manager_id', label: 'Trưởng phòng', type: 'select', options: opts.employees },
        { name: 'phone', label: 'Điện thoại', type: 'text' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'location', label: 'Địa điểm', type: 'text', colSpan: 2 },
        { name: 'description', label: 'Mô tả', type: 'textarea' },
        { name: 'is_active', label: 'Đang hoạt động', type: 'checkbox' },
      ],
    },
  ];
}
