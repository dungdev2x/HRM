import type { FormSection } from '@/components/ui/EntityForm';
import { COURSE_STATUS_LABELS, COURSE_TYPE_LABELS, ENROLLMENT_STATUS_LABELS, toOptions } from '@/types';

export function courseFormSections(): FormSection[] {
  return [
    {
      title: 'Thông tin khóa học',
      fields: [
        { name: 'code', label: 'Mã khóa học', type: 'text', required: true, placeholder: 'VD: DT-ATLD-2026' },
        { name: 'title', label: 'Tên khóa học', type: 'text', required: true },
        { name: 'course_type', label: 'Hình thức', type: 'select', required: true, options: toOptions(COURSE_TYPE_LABELS) },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(COURSE_STATUS_LABELS) },
        { name: 'trainer', label: 'Giảng viên', type: 'text' },
        { name: 'provider', label: 'Đơn vị đào tạo', type: 'text' },
        { name: 'start_date', label: 'Ngày bắt đầu', type: 'date', required: true },
        { name: 'end_date', label: 'Ngày kết thúc', type: 'date', required: true },
        { name: 'duration_hours', label: 'Thời lượng (giờ)', type: 'number', min: 0, step: 0.5 },
        { name: 'location', label: 'Địa điểm / Link', type: 'text' },
        { name: 'cost_per_person', label: 'Chi phí / học viên (VNĐ)', type: 'money' },
        { name: 'capacity', label: 'Sức chứa tối đa', type: 'number', min: 1, step: 1, helpText: 'Bỏ trống = không giới hạn' },
        { name: 'is_mandatory', label: 'Khóa học bắt buộc', type: 'checkbox' },
        { name: 'description', label: 'Nội dung khóa học', type: 'textarea', rows: 5 },
      ],
    },
  ];
}

export function enrollmentFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(ENROLLMENT_STATUS_LABELS) },
        { name: 'score', label: 'Điểm (0-100)', type: 'number', min: 0, max: 100, step: 0.5 },
        { name: 'certificate_url', label: 'Chứng chỉ', type: 'file', colSpan: 2 },
        { name: 'feedback_rating', label: 'Đánh giá khóa học (1-5)', type: 'number', min: 1, max: 5, step: 1 },
        { name: 'feedback', label: 'Nhận xét', type: 'textarea' },
      ],
    },
  ];
}

export function feedbackFormSections(): FormSection[] {
  return [
    {
      fields: [
        { name: 'feedback_rating', label: 'Mức độ hài lòng (1-5)', type: 'number', min: 1, max: 5, step: 1 },
        { name: 'feedback', label: 'Góp ý về khóa học', type: 'textarea' },
      ],
    },
  ];
}
