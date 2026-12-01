import type { FormSection } from '@/components/ui/EntityForm';
import {
  GOAL_STATUS_LABELS,
  REVIEW_CYCLE_STATUS_LABELS,
  REVIEW_CYCLE_TYPE_LABELS,
  toOptions,
  type SelectOption,
} from '@/types';

export function reviewCycleFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'name', label: 'Tên kỳ đánh giá', type: 'text', required: true, placeholder: 'VD: Đánh giá Quý 4/2026', colSpan: 2 },
        { name: 'cycle_type', label: 'Loại kỳ', type: 'select', required: true, options: toOptions(REVIEW_CYCLE_TYPE_LABELS) },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(REVIEW_CYCLE_STATUS_LABELS) },
        { name: 'start_date', label: 'Từ ngày', type: 'date', required: true },
        { name: 'end_date', label: 'Đến ngày', type: 'date', required: true },
        { name: 'description', label: 'Mô tả', type: 'textarea' },
      ],
    },
  ];
}

export function goalFormSections(cycles: SelectOption[], employees: SelectOption[]): FormSection[] {
  return [
    {
      title: 'Mục tiêu',
      fields: [
        { name: 'review_cycle_id', label: 'Kỳ đánh giá', type: 'select', required: true, options: cycles },
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees },
        { name: 'title', label: 'Tên mục tiêu / KPI', type: 'text', required: true, colSpan: 2 },
        { name: 'description', label: 'Mô tả', type: 'textarea' },
        { name: 'unit', label: 'Đơn vị đo', type: 'text', placeholder: '%, VNĐ, hợp đồng...' },
        { name: 'weight', label: 'Trọng số (%)', type: 'number', min: 0, max: 100, step: 1 },
        { name: 'target_value', label: 'Chỉ tiêu', type: 'number' },
        { name: 'due_date', label: 'Hạn hoàn thành', type: 'date' },
      ],
    },
    {
      title: 'Kết quả',
      fields: [
        { name: 'actual_value', label: 'Thực đạt', type: 'number' },
        { name: 'progress', label: 'Tiến độ (%)', type: 'number', min: 0, max: 100, step: 1 },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(GOAL_STATUS_LABELS) },
      ],
    },
  ];
}

export function goalProgressFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'actual_value', label: 'Thực đạt', type: 'number' },
        { name: 'progress', label: 'Tiến độ (%)', type: 'number', required: true, min: 0, max: 100, step: 1 },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(GOAL_STATUS_LABELS) },
      ],
    },
  ];
}

export function selfAssessmentFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'self_score', label: 'Điểm tự đánh giá (0-100)', type: 'number', required: true, min: 0, max: 100, step: 0.5 },
        { name: 'employee_comment', label: 'Tự nhận xét', type: 'textarea', rows: 4 },
      ],
    },
  ];
}

export function managerReviewFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'manager_score', label: 'Điểm quản lý đánh giá (0-100)', type: 'number', required: true, min: 0, max: 100, step: 0.5 },
        { name: 'strengths', label: 'Điểm mạnh', type: 'textarea', rows: 3 },
        { name: 'improvements', label: 'Cần cải thiện', type: 'textarea', rows: 3 },
        { name: 'manager_comment', label: 'Nhận xét chung', type: 'textarea', rows: 3 },
      ],
    },
  ];
}
