import type { FormSection } from '@/components/ui/EntityForm';
import { CONTRACT_STATUS_LABELS, CONTRACT_TYPE_LABELS, toOptions, type SelectOption } from '@/types';

export function contractFormSections(employees: SelectOption[], signers: SelectOption[], lockEmployee = false): FormSection[] {
  return [
    {
      title: 'Thông tin hợp đồng',
      fields: [
        { name: 'contract_no', label: 'Số hợp đồng', type: 'text', helpText: 'Để trống để tự sinh (HD-YYYYMM-0001)' },
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees, disabled: lockEmployee },
        { name: 'contract_type', label: 'Loại hợp đồng', type: 'select', required: true, options: toOptions(CONTRACT_TYPE_LABELS) },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(CONTRACT_STATUS_LABELS), helpText: 'Chọn "Hiệu lực" sẽ cập nhật lương vào hồ sơ nhân viên' },
        { name: 'start_date', label: 'Ngày bắt đầu', type: 'date', required: true },
        { name: 'end_date', label: 'Ngày kết thúc', type: 'date', helpText: 'Để trống với HĐ không xác định thời hạn' },
        { name: 'signed_date', label: 'Ngày ký', type: 'date' },
        { name: 'signed_by', label: 'Đại diện công ty ký', type: 'select', options: signers },
      ],
    },
    {
      title: 'Lương & thời gian làm việc',
      fields: [
        { name: 'base_salary', label: 'Lương cơ bản (VNĐ)', type: 'money', required: true },
        { name: 'insurance_salary', label: 'Lương đóng bảo hiểm (VNĐ)', type: 'money' },
        { name: 'salary_rate', label: 'Tỷ lệ hưởng lương (%)', type: 'number', min: 1, max: 100, helpText: 'VD: thử việc 85%' },
        { name: 'working_hours_per_week', label: 'Số giờ làm/tuần', type: 'number', min: 1, max: 72 },
        { name: 'job_description', label: 'Mô tả công việc', type: 'textarea' },
        { name: 'file_url', label: 'File hợp đồng (scan)', type: 'file' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  ];
}
