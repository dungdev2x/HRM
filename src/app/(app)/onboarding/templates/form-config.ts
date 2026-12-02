import type { FormSection } from '@/components/ui/EntityForm';
import { toOptions } from '@/types';
import { CHECKLIST_ASSIGNEE_LABELS, CHECKLIST_TYPE_LABELS } from '@/types/onboarding';

export function checklistTemplateSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'name', label: 'Tên mẫu', type: 'text', required: true, colSpan: 2 },
        { name: 'checklist_type', label: 'Loại', type: 'select', required: true, options: toOptions(CHECKLIST_TYPE_LABELS) },
        { name: 'description', label: 'Mô tả', type: 'text' },
        { name: 'is_default', label: 'Mẫu mặc định (tự áp dụng)', type: 'checkbox' },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
      ],
    },
  ];
}

export function templateItemSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'title', label: 'Công việc', type: 'text', required: true, colSpan: 2 },
        { name: 'assignee_type', label: 'Người phụ trách', type: 'select', required: true, options: toOptions(CHECKLIST_ASSIGNEE_LABELS) },
        {
          name: 'due_offset_days',
          label: 'Hạn (số ngày so với ngày mốc)',
          type: 'number',
          step: 1,
          helpText: 'Số âm: trước ngày mốc; 0: đúng ngày mốc; số dương: sau ngày mốc',
        },
        { name: 'description', label: 'Mô tả, hướng dẫn', type: 'textarea', rows: 2 },
      ],
    },
  ];
}
