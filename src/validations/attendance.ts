import { z } from 'zod';
import {
  bool,
  optionalDateTime,
  optionalString,
  optionalTime,
  requiredDate,
  requiredId,
  requiredString,
  requiredTime,
  optionalDate,
  optionalId,
} from '@/lib/validation';
import { ATTENDANCE_STATUSES, CHECK_METHODS } from '@/types';

/** Ca lam viec */
export const workShiftSchema = z.object({
  code: requiredString('Mã ca', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên ca', 100),
  start_time: requiredTime('Giờ bắt đầu'),
  end_time: requiredTime('Giờ kết thúc'),
  break_start: optionalTime(),
  break_end: optionalTime(),
  work_hours: z.coerce.number({ error: 'Số giờ công phải là số' }).min(0.5, 'Tối thiểu 0.5 giờ').max(24, 'Tối đa 24 giờ'),
  late_grace_minutes: z.coerce.number().int().min(0).max(240).default(5),
  early_grace_minutes: z.coerce.number().int().min(0).max(240).default(5),
  is_night_shift: bool(),
  is_default: bool(),
  is_active: bool(),
});
export type WorkShiftInput = z.infer<typeof workShiftSchema>;

/** Chuoi thu trong tuan '1,2,3,4,5' -> chuan hoa, sap xep */
const weekdaysString = z
  .string({ error: 'Các thứ áp dụng là bắt buộc' })
  .trim()
  .regex(/^[1-7](\s*,\s*[1-7])*$/, 'Nhập các số từ 1 (Thứ 2) đến 7 (Chủ nhật), cách nhau bởi dấu phẩy')
  .transform((v) =>
    Array.from(new Set(v.split(',').map((x) => Number(x.trim()))))
      .sort((a, b) => a - b)
      .join(','),
  );

/** Phan ca */
export const shiftAssignmentSchema = z
  .object({
    employee_id: requiredId('Nhân viên'),
    shift_id: requiredId('Ca làm việc'),
    effective_from: requiredDate('Ngày bắt đầu'),
    effective_to: optionalDate(),
    weekdays: weekdaysString,
    note: optionalString(255),
  })
  .refine((d) => !d.effective_to || d.effective_to >= d.effective_from, {
    message: 'Ngày kết thúc phải sau ngày bắt đầu',
    path: ['effective_to'],
  });
export type ShiftAssignmentInput = z.infer<typeof shiftAssignmentSchema>;

/** Ngay le */
export const holidaySchema = z.object({
  name: requiredString('Tên ngày lễ', 150),
  holiday_date: requiredDate('Ngày'),
  is_paid: bool(),
  is_recurring: bool(),
  description: optionalString(255),
});
export type HolidayInput = z.infer<typeof holidaySchema>;

export const generateHolidaysSchema = z.object({
  year: z.coerce.number({ error: 'Năm không hợp lệ' }).int().min(2000).max(2100),
});
export type GenerateHolidaysInput = z.infer<typeof generateHolidaysSchema>;

/** Ban ghi cham cong nhap tay boi HR */
export const attendanceRecordSchema = z
  .object({
    employee_id: requiredId('Nhân viên'),
    work_date: requiredDate('Ngày công'),
    shift_id: optionalId(),
    check_in_at: optionalDateTime(),
    check_out_at: optionalDateTime(),
    check_in_method: z.enum(CHECK_METHODS).default('manual'),
    /** Neu de trong, trang thai duoc tinh tu dong tu gio vao/ra */
    status: z
      .union([z.enum(ATTENDANCE_STATUSES), z.null(), z.undefined(), z.literal('')]).optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    note: optionalString(255),
  })
  .refine((d) => !d.check_in_at || !d.check_out_at || d.check_out_at > d.check_in_at, {
    message: 'Giờ ra phải sau giờ vào',
    path: ['check_out_at'],
  });
export type AttendanceRecordInput = z.infer<typeof attendanceRecordSchema>;

/** Don giai trinh cham cong */
export const attendanceAdjustmentSchema = z
  .object({
    work_date: requiredDate('Ngày công'),
    requested_check_in: optionalDateTime(),
    requested_check_out: optionalDateTime(),
    reason: requiredString('Lý do', 500),
    /** Chi HR duoc tao giai trinh thay nhan vien */
    employee_id: optionalId(),
  })
  .refine((d) => d.requested_check_in || d.requested_check_out, {
    message: 'Nhập ít nhất giờ vào hoặc giờ ra đề nghị',
    path: ['requested_check_in'],
  })
  .refine((d) => !d.requested_check_in || !d.requested_check_out || d.requested_check_out > d.requested_check_in, {
    message: 'Giờ ra phải sau giờ vào',
    path: ['requested_check_out'],
  });
export type AttendanceAdjustmentInput = z.infer<typeof attendanceAdjustmentSchema>;
