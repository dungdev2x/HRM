import { z } from 'zod';
import { optionalId, optionalString, requiredId, requiredString } from '@/lib/validation';
import { PROCESS_ASSIGNEE_TYPES, PROCESS_CATEGORIES, PROCESS_STEP_ACTIONS, PROCESS_STEP_TYPES } from '@/types/process';

/** 1 buoc trong mau quy trinh (thu tu = vi tri trong mang) */
export const processStepSchema = z
  .object({
    name: requiredString('Tên bước', 200),
    description: optionalString(2000),
    checklist: optionalString(2000),
    step_type: z.enum(PROCESS_STEP_TYPES, { error: 'Loại bước không hợp lệ' }),
    assignee_type: z.enum(PROCESS_ASSIGNEE_TYPES, { error: 'Cách phân công không hợp lệ' }),
    assignee_role: optionalString(50),
    assignee_user_id: optionalId(),
    duration_days: z.coerce
      .number({ error: 'Thời hạn phải là số' })
      .int('Thời hạn là số ngày nguyên')
      .min(0, 'Thời hạn không được âm')
      .max(365, 'Thời hạn tối đa 365 ngày'),
    is_required: z.coerce.boolean().default(true),
  })
  .refine((s) => s.assignee_type !== 'role' || !!s.assignee_role, { message: 'Chọn vai trò phụ trách', path: ['assignee_role'] })
  .refine((s) => s.assignee_type !== 'user' || !!s.assignee_user_id, { message: 'Chọn người phụ trách', path: ['assignee_user_id'] })
  // Buoc phe duyet luon bat buoc (khong the bo qua)
  .transform((s) => ({
    ...s,
    assignee_role: s.assignee_type === 'role' ? s.assignee_role : null,
    assignee_user_id: s.assignee_type === 'user' ? s.assignee_user_id : null,
    is_required: s.step_type === 'approval' ? true : s.is_required,
  }));
export type ProcessStepInput = z.infer<typeof processStepSchema>;

/** Tao / sua mau quy trinh kem danh sach buoc */
export const processTemplateSchema = z.object({
  code: z
    .string({ error: 'Mã quy trình là bắt buộc' })
    .trim()
    .min(1, 'Mã quy trình là bắt buộc')
    .max(50, 'Mã quy trình tối đa 50 ký tự')
    .regex(/^[A-Za-z0-9_.-]+$/, 'Mã chỉ gồm chữ không dấu, số, dấu gạch')
    .transform((v) => v.toUpperCase()),
  name: requiredString('Tên quy trình', 200),
  category: z.enum(PROCESS_CATEGORIES, { error: 'Nhóm quy trình không hợp lệ' }),
  description: optionalString(2000),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Màu không hợp lệ')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  is_active: z.coerce.boolean().default(true),
  steps: z.array(processStepSchema, { error: 'Danh sách bước không hợp lệ' }).min(1, 'Quy trình cần ít nhất 1 bước').max(50, 'Tối đa 50 bước'),
});
export type ProcessTemplateInput = z.infer<typeof processTemplateSchema>;

/** Khoi tao phieu quy trinh tu mau */
export const processStartSchema = z.object({
  template_id: requiredId('Mẫu quy trình'),
  title: optionalString(255),
  subject_employee_id: optionalId(),
  note: optionalString(2000),
});
export type ProcessStartInput = z.infer<typeof processStartSchema>;

/** Xu ly buoc dang thuc hien */
export const processStepActionSchema = z
  .object({
    action: z.enum(PROCESS_STEP_ACTIONS, { error: 'Thao tác không hợp lệ' }),
    note: optionalString(1000),
  })
  .refine((d) => d.action !== 'reject' || !!d.note, { message: 'Vui lòng nhập lý do từ chối', path: ['note'] });
export type ProcessStepActionInput = z.infer<typeof processStepActionSchema>;

export const processCancelSchema = z.object({
  reason: requiredString('Lý do hủy', 500),
});
