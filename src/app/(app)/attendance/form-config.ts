import type { FormSection } from '@/components/ui/EntityForm';
import { ATTENDANCE_STATUS_LABELS, CHECK_METHOD_LABELS, toOptions, type SelectOption } from '@/types';

export interface AttendanceFormOptions {
  employees: SelectOption[];
  shifts: SelectOption[];
}

/** Form nhap/sua cham cong thu cong (HR) */
export function attendanceFormSections(opts: AttendanceFormOptions): FormSection[] {
  return [
    {
      title: 'Thông tin chấm công',
      fields: [
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: opts.employees },
        { name: 'work_date', label: 'Ngày công', type: 'date', required: true },
        { name: 'shift_id', label: 'Ca làm việc', type: 'select', options: opts.shifts, helpText: 'Để trống để tự xác định theo phân ca' },
        { name: 'check_in_method', label: 'Hình thức', type: 'select', required: true, options: toOptions(CHECK_METHOD_LABELS) },
        { name: 'check_in_at', label: 'Giờ vào', type: 'datetime-local' },
        { name: 'check_out_at', label: 'Giờ ra', type: 'datetime-local' },
        {
          name: 'status',
          label: 'Trạng thái (ghi đè)',
          type: 'select',
          options: toOptions(ATTENDANCE_STATUS_LABELS),
          helpText: 'Để trống để hệ thống tự tính theo giờ vào, giờ ra. Công tác được tính 1 công, vắng hoặc nghỉ tính 0 công',
        },
        { name: 'note', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  ];
}

export interface AdjustmentFormOptions {
  /** Chi HR moi co danh sach nhan vien de tao thay */
  employees: SelectOption[] | null;
}

export function adjustmentFormSections(opts: AdjustmentFormOptions): FormSection[] {
  return [
    {
      title: 'Đơn giải trình chấm công',
      fields: [
        ...(opts.employees
          ? [
              {
                name: 'employee_id',
                label: 'Nhân viên',
                type: 'select' as const,
                options: opts.employees,
                helpText: 'Để trống nếu giải trình cho chính bạn',
              },
            ]
          : []),
        { name: 'work_date', label: 'Ngày công', type: 'date', required: true },
        { name: 'requested_check_in', label: 'Giờ vào đề nghị', type: 'datetime-local' },
        { name: 'requested_check_out', label: 'Giờ ra đề nghị', type: 'datetime-local' },
        { name: 'reason', label: 'Lý do', type: 'textarea', required: true, placeholder: 'VD: Quên chấm công, máy chấm công lỗi, đi công tác...' },
      ],
    },
  ];
}

export const WORKDAY_HELP = 'Nhập các thứ áp dụng, cách nhau bằng dấu phẩy. Số 1 là thứ 2, 6 là thứ 7, 7 là chủ nhật. VD: 1,2,3,4,5';

export function shiftFormSections(): FormSection[] {
  return [
    {
      title: 'Thông tin ca',
      fields: [
        { name: 'code', label: 'Mã ca', type: 'text', required: true, placeholder: 'VD: HC' },
        { name: 'name', label: 'Tên ca', type: 'text', required: true, placeholder: 'VD: Ca hành chính' },
        { name: 'start_time', label: 'Giờ bắt đầu', type: 'time', required: true },
        { name: 'end_time', label: 'Giờ kết thúc', type: 'time', required: true },
        { name: 'break_start', label: 'Bắt đầu nghỉ giữa ca', type: 'time' },
        { name: 'break_end', label: 'Kết thúc nghỉ giữa ca', type: 'time' },
        { name: 'work_hours', label: 'Số giờ công chuẩn', type: 'number', required: true, step: 0.5, min: 0.5 },
        { name: 'late_grace_minutes', label: 'Cho phép đi muộn (phút)', type: 'number', min: 0, step: 1 },
        { name: 'early_grace_minutes', label: 'Cho phép về sớm (phút)', type: 'number', min: 0, step: 1 },
        { name: 'is_night_shift', label: 'Ca đêm', type: 'checkbox' },
        { name: 'is_default', label: 'Ca mặc định (áp dụng khi chưa phân ca)', type: 'checkbox' },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
      ],
    },
  ];
}

export function shiftAssignmentFormSections(opts: AttendanceFormOptions): FormSection[] {
  return [
    {
      title: 'Phân ca',
      fields: [
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: opts.employees },
        { name: 'shift_id', label: 'Ca làm việc', type: 'select', required: true, options: opts.shifts },
        { name: 'effective_from', label: 'Áp dụng từ ngày', type: 'date', required: true },
        { name: 'effective_to', label: 'Đến ngày', type: 'date', helpText: 'Để trống nếu không giới hạn' },
        { name: 'weekdays', label: 'Các thứ áp dụng', type: 'text', required: true, helpText: WORKDAY_HELP, colSpan: 2 },
        { name: 'note', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  ];
}
