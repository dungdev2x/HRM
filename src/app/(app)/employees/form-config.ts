import type { FormSection } from '@/components/ui/EntityForm';
import {
  EDUCATION_LEVEL_LABELS,
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  MARITAL_STATUS_LABELS,
  PIT_METHOD_LABELS,
  toOptions,
  type SelectOption,
} from '@/types';

export interface EmployeeFormOptions {
  departments: SelectOption[];
  positions: SelectOption[];
  managers: SelectOption[];
}

export function employeeFormSections(opts: EmployeeFormOptions): FormSection[] {
  return [
    {
      title: 'Thông tin cá nhân',
      fields: [
        { name: 'employee_code', label: 'Mã nhân viên', type: 'text', helpText: 'Để trống để hệ thống tự tạo mã (NV0001, NV0002…)' },
        { name: 'full_name', label: 'Họ và tên', type: 'text', required: true },
        { name: 'gender', label: 'Giới tính', type: 'select', required: true, options: toOptions(GENDER_LABELS) },
        { name: 'date_of_birth', label: 'Ngày sinh', type: 'date' },
        { name: 'place_of_birth', label: 'Nơi sinh', type: 'text' },
        { name: 'marital_status', label: 'Tình trạng hôn nhân', type: 'select', options: toOptions(MARITAL_STATUS_LABELS) },
        { name: 'nationality', label: 'Quốc tịch', type: 'text', placeholder: 'Việt Nam' },
        { name: 'ethnicity', label: 'Dân tộc', type: 'text' },
        { name: 'education_level', label: 'Trình độ học vấn', type: 'select', options: toOptions(EDUCATION_LEVEL_LABELS) },
        { name: 'major', label: 'Chuyên ngành', type: 'text' },
        { name: 'avatar_url', label: 'Ảnh đại diện', type: 'file' },
      ],
    },
    {
      title: 'Giấy tờ & bảo hiểm',
      fields: [
        { name: 'national_id', label: 'Số CCCD', type: 'text' },
        { name: 'national_id_issued_date', label: 'Ngày cấp', type: 'date' },
        { name: 'national_id_issued_place', label: 'Nơi cấp', type: 'text', colSpan: 2 },
        { name: 'tax_code', label: 'Mã số thuế cá nhân', type: 'text' },
        { name: 'social_insurance_no', label: 'Số sổ BHXH', type: 'text' },
      ],
    },
    {
      title: 'Liên hệ',
      fields: [
        { name: 'email', label: 'Email công ty', type: 'email' },
        { name: 'personal_email', label: 'Email cá nhân', type: 'email' },
        { name: 'phone', label: 'Điện thoại', type: 'text' },
        { name: 'current_address', label: 'Địa chỉ hiện tại', type: 'text', colSpan: 2 },
        { name: 'permanent_address', label: 'Hộ khẩu thường trú', type: 'text', colSpan: 2 },
        { name: 'emergency_contact_name', label: 'Người liên hệ khẩn cấp', type: 'text' },
        { name: 'emergency_contact_phone', label: 'SĐT liên hệ khẩn cấp', type: 'text' },
        { name: 'emergency_contact_relation', label: 'Quan hệ', type: 'text' },
      ],
    },
    {
      title: 'Công việc',
      fields: [
        { name: 'department_id', label: 'Phòng ban', type: 'select', options: opts.departments },
        { name: 'position_id', label: 'Chức vụ', type: 'select', options: opts.positions },
        { name: 'manager_id', label: 'Quản lý trực tiếp', type: 'select', options: opts.managers },
        { name: 'employment_type', label: 'Loại hình', type: 'select', required: true, options: toOptions(EMPLOYMENT_TYPE_LABELS) },
        { name: 'status', label: 'Trạng thái', type: 'select', required: true, options: toOptions(EMPLOYEE_STATUS_LABELS) },
        { name: 'hire_date', label: 'Ngày vào làm', type: 'date', required: true },
        { name: 'probation_end_date', label: 'Ngày kết thúc thử việc', type: 'date' },
      ],
    },
    {
      title: 'Lương & ngân hàng',
      fields: [
        { name: 'base_salary', label: 'Lương cơ bản (VNĐ)', type: 'money', required: true },
        { name: 'insurance_salary', label: 'Lương đóng bảo hiểm (VNĐ)', type: 'money', helpText: 'Để trống nếu bằng lương cơ bản' },
        {
          name: 'pit_method',
          label: 'Cách tính thuế TNCN',
          type: 'select',
          required: true,
          options: toOptions(PIT_METHOD_LABELS),
          helpText: 'Cộng tác viên, HĐ dưới 3 tháng: khấu trừ 10% khi thu nhập từ 2 triệu/lần',
        },
        { name: 'is_union_member', label: 'Là đoàn viên công đoàn (trừ đoàn phí)', type: 'checkbox' },
        { name: 'bank_name', label: 'Ngân hàng', type: 'text' },
        { name: 'bank_account_no', label: 'Số tài khoản', type: 'text' },
        { name: 'bank_account_name', label: 'Chủ tài khoản', type: 'text' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  ];
}
