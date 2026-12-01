import type { FormSection } from '@/components/ui/EntityForm';
import type { SelectOption } from '@/types';

export function userFormSections(employees: SelectOption[], roles: SelectOption[], isEdit: boolean): FormSection[] {
  return [
    {
      title: 'Tài khoản',
      fields: [
        { name: 'email', label: 'Email đăng nhập', type: 'email', required: true },
        { name: 'full_name', label: 'Họ tên hiển thị', type: 'text', required: true },
        { name: 'role', label: 'Vai trò', type: 'select', required: true, options: roles, helpText: 'Quyền của từng vai trò cấu hình tại mục Phân quyền' },
        {
          name: 'employee_id',
          label: 'Liên kết hồ sơ nhân viên',
          type: 'select',
          options: employees,
          helpText: 'Bắt buộc để dùng chức năng tự phục vụ (chấm công, nghỉ phép, phiếu lương...)',
        },
        {
          name: 'password',
          label: isEdit ? 'Mật khẩu mới' : 'Mật khẩu',
          type: 'password',
          required: !isEdit,
          helpText: isEdit ? 'Để trống nếu không đổi mật khẩu' : 'Tối thiểu 8 ký tự',
        },
        { name: 'is_active', label: 'Đang hoạt động', type: 'checkbox' },
      ],
    },
  ];
}
