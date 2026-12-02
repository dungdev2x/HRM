import type { FormSection } from '@/components/ui/EntityForm';
import { ANNOUNCEMENT_CATEGORY_LABELS, PRIORITY_LABELS, toOptions, type SelectOption } from '@/types';

export function announcementFormSections(departments: SelectOption[]): FormSection[] {
  return [
    {
      fields: [
        { name: 'title', label: 'Tiêu đề', type: 'text', required: true, colSpan: 2 },
        { name: 'category', label: 'Danh mục', type: 'select', required: true, options: toOptions(ANNOUNCEMENT_CATEGORY_LABELS) },
        { name: 'priority', label: 'Mức độ ưu tiên', type: 'select', required: true, options: toOptions(PRIORITY_LABELS) },
        {
          name: 'department_id',
          label: 'Gửi tới phòng ban',
          type: 'select',
          options: departments,
          helpText: 'Bỏ trống để gửi toàn công ty',
        },
        { name: 'is_pinned', label: 'Ghim lên đầu', type: 'checkbox' },
        {
          name: 'published_at',
          label: 'Thời điểm đăng',
          type: 'datetime-local',
          helpText: 'Bỏ trống để lưu nháp. Thông báo khẩn hoặc ưu tiên cao sẽ được gửi tới người nhận khi đăng',
        },
        { name: 'expires_at', label: 'Hết hạn hiển thị', type: 'datetime-local' },
        { name: 'content', label: 'Nội dung', type: 'textarea', required: true, rows: 10 },
      ],
    },
  ];
}
