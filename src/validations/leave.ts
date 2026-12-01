import { z } from 'zod';
import { bool, optionalId, optionalString, requiredDate, requiredId, requiredString, requiredTime } from '@/lib/validation';
import { LEAVE_SESSIONS, OVERTIME_TYPES } from '@/types';

/** Loai nghi phep */
export const leaveTypeSchema = z.object({
  code: requiredString('Mã loại phép', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên loại phép', 100),
  days_per_year: z.coerce.number({ error: 'Số ngày phải là số' }).min(0, 'Không được âm').max(365),
  is_paid: bool(),
  requires_attachment: bool(),
  allow_carry_over: bool(),
  max_carry_over_days: z.coerce.number().min(0, 'Không được âm').max(365).default(0),
  color: optionalString(20),
  description: optionalString(255),
  is_active: bool(),
});
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;

/** Dieu chinh quy phep */
export const leaveBalanceSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  leave_type_id: requiredId('Loại phép'),
  year: z.coerce.number({ error: 'Năm không hợp lệ' }).int().min(2000).max(2100),
  entitled_days: z.coerce.number().min(0, 'Không được âm').max(365),
  carried_over_days: z.coerce.number().min(0, 'Không được âm').max(365).default(0),
  adjustment_days: z.coerce.number().min(-365).max(365).default(0),
});
export type LeaveBalanceInput = z.infer<typeof leaveBalanceSchema>;

export const leaveBalanceUpdateSchema = z.object({
  entitled_days: z.coerce.number().min(0, 'Không được âm').max(365),
  carried_over_days: z.coerce.number().min(0, 'Không được âm').max(365),
  adjustment_days: z.coerce.number().min(-365).max(365),
});
export type LeaveBalanceUpdateInput = z.infer<typeof leaveBalanceUpdateSchema>;

export const initializeBalancesSchema = z.object({
  year: z.coerce.number({ error: 'Năm không hợp lệ' }).int().min(2000).max(2100),
});
export type InitializeBalancesInput = z.infer<typeof initializeBalancesSchema>;

/** Don nghi phep */
export const leaveRequestSchema = z
  .object({
    employee_id: optionalId(),
    leave_type_id: requiredId('Loại nghỉ phép'),
    start_date: requiredDate('Từ ngày'),
    end_date: requiredDate('Đến ngày'),
    start_session: z.enum(LEAVE_SESSIONS).default('full'),
    end_session: z.enum(LEAVE_SESSIONS).default('full'),
    reason: requiredString('Lý do', 500),
    attachment_url: optionalString(500),
    handover_to: optionalId(),
  })
  .refine((d) => d.end_date >= d.start_date, { message: 'Đến ngày phải sau hoặc bằng Từ ngày', path: ['end_date'] });
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;

/** Don lam them gio */
export const overtimeRequestSchema = z.object({
  employee_id: optionalId(),
  work_date: requiredDate('Ngày làm thêm'),
  start_time: requiredTime('Giờ bắt đầu'),
  end_time: requiredTime('Giờ kết thúc'),
  overtime_type: z.enum(OVERTIME_TYPES, { error: 'Loại làm thêm không hợp lệ' }),
  rate_multiplier: z
    .preprocess(
      (v) => (v === '' || v === undefined ? null : v),
      z.coerce.number().min(1, 'Hệ số tối thiểu 1').max(5, 'Hệ số tối đa 5').nullable(),
    )
    .optional()
    .transform((v) => v ?? null),
  /** Quy doi thanh ngay nghi bu (chi ngay nghi / ngay le) */
  compensate_with_leave: z.coerce.boolean().default(false),
  reason: requiredString('Lý do', 500),
});
export type OvertimeRequestInput = z.infer<typeof overtimeRequestSchema>;
