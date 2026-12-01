import type { FormSection } from '@/components/ui/EntityForm';
import { LEAVE_SESSION_LABELS, OVERTIME_TYPE_LABELS, toOptions, type SelectOption } from '@/types';

export interface LeaveRequestFormOptions {
  /** Danh sach nhan vien (chi HR duoc tao don thay) */
  employees: SelectOption[] | null;
  leaveTypes: SelectOption[];
  handoverEmployees: SelectOption[];
}

export function leaveRequestFormSections(opts: LeaveRequestFormOptions): FormSection[] {
  const sessions = toOptions(LEAVE_SESSION_LABELS);
  return [
    {
      title: 'Thông tin nghỉ phép',
      fields: [
        ...(opts.employees
          ? [
              {
                name: 'employee_id',
                label: 'Nhân viên',
                type: 'select' as const,
                options: opts.employees,
                helpText: 'Để trống nếu tạo đơn cho chính bạn',
                colSpan: 2 as const,
              },
            ]
          : []),
        { name: 'leave_type_id', label: 'Loại nghỉ phép', type: 'select', required: true, options: opts.leaveTypes, colSpan: 2 },
        { name: 'start_date', label: 'Từ ngày', type: 'date', required: true },
        { name: 'start_session', label: 'Buổi bắt đầu', type: 'select', required: true, options: sessions, helpText: 'Chọn "Buổi chiều" nếu nghỉ từ chiều ngày bắt đầu' },
        { name: 'end_date', label: 'Đến ngày', type: 'date', required: true },
        { name: 'end_session', label: 'Buổi kết thúc', type: 'select', required: true, options: sessions, helpText: 'Chọn "Buổi sáng" nếu chỉ nghỉ sáng ngày kết thúc' },
        { name: 'handover_to', label: 'Người nhận bàn giao', type: 'select', options: opts.handoverEmployees },
        { name: 'attachment_url', label: 'Giấy tờ đính kèm', type: 'file' },
        { name: 'reason', label: 'Lý do', type: 'textarea', required: true },
      ],
    },
  ];
}

export function leaveTypeFormSections(): FormSection[] {
  return [
    {
      title: 'Loại nghỉ phép',
      fields: [
        { name: 'code', label: 'Mã', type: 'text', required: true, placeholder: 'VD: AL', helpText: 'Mã "AL" là phép năm: tự tính theo tháng làm việc và thâm niên' },
        { name: 'name', label: 'Tên loại phép', type: 'text', required: true },
        { name: 'days_per_year', label: 'Số ngày / năm', type: 'number', required: true, step: 0.5, min: 0, helpText: '0 = không giới hạn, không trừ quỹ phép' },
        { name: 'max_carry_over_days', label: 'Số ngày chuyển tối đa sang năm sau', type: 'number', step: 0.5, min: 0 },
        { name: 'color', label: 'Màu hiển thị', type: 'text', placeholder: '#22c55e' },
        { name: 'description', label: 'Mô tả', type: 'text' },
        { name: 'is_paid', label: 'Hưởng lương', type: 'checkbox' },
        { name: 'requires_attachment', label: 'Bắt buộc đính kèm giấy tờ', type: 'checkbox' },
        { name: 'allow_carry_over', label: 'Cho phép chuyển phép sang năm sau', type: 'checkbox' },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
      ],
    },
  ];
}

export interface LeaveBalanceFormOptions {
  employees: SelectOption[];
  leaveTypes: SelectOption[];
}

export function leaveBalanceCreateSections(opts: LeaveBalanceFormOptions): FormSection[] {
  return [
    {
      title: 'Quỹ phép',
      fields: [
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: opts.employees },
        { name: 'leave_type_id', label: 'Loại phép', type: 'select', required: true, options: opts.leaveTypes },
        { name: 'year', label: 'Năm', type: 'number', required: true, step: 1 },
        { name: 'entitled_days', label: 'Số ngày được hưởng', type: 'number', required: true, step: 0.5, min: 0 },
        { name: 'carried_over_days', label: 'Phép năm trước chuyển sang', type: 'number', step: 0.5, min: 0 },
        { name: 'adjustment_days', label: 'Điều chỉnh (+/-)', type: 'number', step: 0.5 },
      ],
    },
  ];
}

export function leaveBalanceUpdateSections(): FormSection[] {
  return [
    {
      title: 'Điều chỉnh quỹ phép',
      fields: [
        { name: 'entitled_days', label: 'Số ngày được hưởng', type: 'number', required: true, step: 0.5, min: 0 },
        { name: 'carried_over_days', label: 'Phép năm trước chuyển sang', type: 'number', required: true, step: 0.5, min: 0 },
        { name: 'adjustment_days', label: 'Điều chỉnh (+/-)', type: 'number', required: true, step: 0.5, helpText: 'Số dương để cộng thêm, số âm để trừ bớt' },
      ],
    },
  ];
}

export interface OvertimeFormOptions {
  employees: SelectOption[] | null;
}

export function overtimeFormSections(opts: OvertimeFormOptions): FormSection[] {
  return [
    {
      title: 'Đăng ký làm thêm giờ',
      fields: [
        ...(opts.employees
          ? [
              {
                name: 'employee_id',
                label: 'Nhân viên',
                type: 'select' as const,
                options: opts.employees,
                helpText: 'Để trống nếu đăng ký cho chính bạn',
                colSpan: 2 as const,
              },
            ]
          : []),
        { name: 'work_date', label: 'Ngày làm thêm', type: 'date', required: true },
        { name: 'overtime_type', label: 'Loại làm thêm', type: 'select', required: true, options: toOptions(OVERTIME_TYPE_LABELS) },
        { name: 'start_time', label: 'Từ giờ', type: 'time', required: true },
        { name: 'end_time', label: 'Đến giờ', type: 'time', required: true, helpText: 'Nếu qua nửa đêm, nhập giờ của ngày hôm sau' },
        { name: 'rate_multiplier', label: 'Hệ số lương', type: 'number', step: 0.05, min: 1, helpText: 'Để trống để dùng hệ số mặc định theo loại' },
        {
          name: 'compensate_with_leave',
          label: 'Đổi thành ngày nghỉ bù (không nhận tiền làm thêm)',
          type: 'checkbox',
          helpText: 'Chỉ áp dụng khi làm vào ngày nghỉ hằng tuần / ngày lễ. Mặc định 8 giờ = 1 ngày nghỉ bù (làm tròn 0,5 ngày).',
        },
        { name: 'reason', label: 'Nội dung công việc / lý do', type: 'textarea', required: true },
      ],
    },
  ];
}
