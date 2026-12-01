import type { FormSection } from '@/components/ui/EntityForm';

export function holidayFormSections(): FormSection[] {
  return [
    {
      title: 'Ngày lễ',
      fields: [
        { name: 'name', label: 'Tên ngày lễ', type: 'text', required: true },
        { name: 'holiday_date', label: 'Ngày', type: 'date', required: true },
        { name: 'description', label: 'Mô tả', type: 'text', colSpan: 2 },
        { name: 'is_paid', label: 'Nghỉ hưởng lương', type: 'checkbox' },
        { name: 'is_recurring', label: 'Lặp lại hằng năm (theo dương lịch)', type: 'checkbox' },
      ],
    },
  ];
}
