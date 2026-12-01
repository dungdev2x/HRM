import { z } from 'zod';
import { bool, optionalId, optionalMoney, optionalString, requiredDate, requiredId, requiredString } from '@/lib/validation';
import { APPROVAL_REQUEST_TYPES, APPROVER_TYPES } from '@/types/approval';

export const workflowStepSchema = z
  .object({
    name: requiredString('Tên bước', 150),
    approver_type: z.enum(APPROVER_TYPES, { error: 'Loại người duyệt không hợp lệ' }),
    role_code: optionalString(50),
    user_id: optionalId(),
    allow_self_skip: bool(),
  })
  .refine((s) => s.approver_type !== 'role' || !!s.role_code, { message: 'Vui lòng chọn vai trò duyệt', path: ['role_code'] })
  .refine((s) => s.approver_type !== 'specific_user' || !!s.user_id, { message: 'Vui lòng chọn người duyệt', path: ['user_id'] });
export type WorkflowStepInput = z.infer<typeof workflowStepSchema>;

export const workflowSchema = z.object({
  request_type: z.enum(APPROVAL_REQUEST_TYPES, { error: 'Loại đơn không hợp lệ' }),
  name: requiredString('Tên luồng duyệt', 150),
  description: optionalString(255),
  condition_min_days: optionalMoney(),
  condition_min_amount: optionalMoney(),
  is_active: bool(),
  priority: z.coerce.number().int().min(0).max(1000).default(0),
  steps: z.array(workflowStepSchema).min(1, 'Luồng duyệt cần ít nhất 1 bước').max(10, 'Tối đa 10 bước'),
});
export type WorkflowInput = z.infer<typeof workflowSchema>;

export const delegationSchema = z
  .object({
    /** Chi nguoi co quyen quan ly luong duyet moi duoc tao uy quyen thay nguoi khac */
    from_user_id: optionalId(),
    to_user_id: requiredId('Người được ủy quyền'),
    start_date: requiredDate('Từ ngày'),
    end_date: requiredDate('Đến ngày'),
    /** Mang loai don; form 1 lua chon gui chuoi don -> chuyen thanh mang; rong = moi loai */
    request_types: z
      .preprocess(
        (v) => (v === '' || v === undefined || v === null ? null : typeof v === 'string' ? [v] : v),
        z.array(z.enum(APPROVAL_REQUEST_TYPES)).nullable(),
      )
      .optional()
      .transform((v) => (v && v.length ? v : null)),
    reason: optionalString(255),
  })
  .refine((d) => d.end_date >= d.start_date, { message: 'Đến ngày phải sau hoặc bằng Từ ngày', path: ['end_date'] });
export type DelegationInput = z.infer<typeof delegationSchema>;

/** Duyet hang loat tu Hop duyet */
export const bulkDecisionSchema = z
  .object({
    items: z
      .array(z.object({ request_type: z.enum(APPROVAL_REQUEST_TYPES), request_id: z.coerce.number().int().positive() }))
      .min(1, 'Chưa chọn đơn nào')
      .max(100, 'Tối đa 100 đơn mỗi lần'),
    decision: z.enum(['approved', 'rejected']),
    reject_reason: optionalString(255),
  })
  .refine((d) => d.decision === 'approved' || !!d.reject_reason, { message: 'Vui lòng nhập lý do từ chối', path: ['reject_reason'] });
export type BulkDecisionInput = z.infer<typeof bulkDecisionSchema>;
