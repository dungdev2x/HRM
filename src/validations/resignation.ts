import { z } from 'zod';
import { optionalDate, optionalId, optionalString, requiredDate, requiredString } from '@/lib/validation';

export const resignationSchema = z
  .object({
    employee_id: optionalId(),
    submitted_date: optionalDate(),
    expected_last_day: requiredDate('Ngày làm việc cuối dự kiến'),
    reason: requiredString('Lý do nghỉ việc', 5000),
    handover_to: optionalId(),
    handover_note: optionalString(5000),
  });
export type ResignationInput = z.infer<typeof resignationSchema>;

export const resignationApprovalSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reject_reason: optionalString(255),
    approved_last_day: optionalDate(),
  })
  .refine((d) => d.decision === 'approved' || !!d.reject_reason, {
    message: 'Vui lòng nhập lý do từ chối',
    path: ['reject_reason'],
  });
export type ResignationApprovalInput = z.infer<typeof resignationApprovalSchema>;

export const resignationCompleteSchema = z.object({
  assets_returned: z.coerce.boolean().default(true),
  final_settlement_done: z.coerce.boolean().default(true),
});
export type ResignationCompleteInput = z.infer<typeof resignationCompleteSchema>;
