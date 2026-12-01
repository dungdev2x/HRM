import { z } from 'zod';
import { bool, optionalDate, optionalString, requiredString } from '@/lib/validation';
import { DEPENDENT_RELATIONSHIPS } from '@/types/employee';
import { PROFILE_EDITABLE_FIELDS } from '@/types/selfservice';

const dependentDraftSchema = z.object({
  full_name: requiredString('Họ tên người phụ thuộc', 150),
  relationship: z.enum(DEPENDENT_RELATIONSHIPS, { error: 'Vui lòng chọn quan hệ' }),
  date_of_birth: optionalDate(),
  national_id: optionalString(20),
  tax_code: optionalString(20),
  is_tax_dependent: bool(),
  deduction_from: optionalDate(),
});

/** Gia tri moi cua cac truong (chi gui truong thay doi; '' / null = xoa gia tri) */
const changesSchema = z
  .record(z.string(), z.union([z.string(), z.null()]))
  .refine((obj) => Object.keys(obj).every((k) => (PROFILE_EDITABLE_FIELDS as readonly string[]).includes(k)), 'Có trường không được phép cập nhật')
  .transform((obj) => {
    const out: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(obj)) out[k] = typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, 255) : null;
    return out;
  });

export const profileRequestSchema = z
  .object({
    changes: changesSchema.default({}),
    dependents_add: z.array(dependentDraftSchema).max(10).default([]),
    dependents_remove: z.array(z.coerce.number().int().positive()).max(20).default([]),
    reason: optionalString(500),
    attachment_url: optionalString(500),
  })
  .refine((d) => Object.keys(d.changes).length + d.dependents_add.length + d.dependents_remove.length > 0, {
    message: 'Bạn chưa thay đổi thông tin nào',
    path: ['changes'],
  });
export type ProfileRequestInput = z.infer<typeof profileRequestSchema>;

export const profileReviewSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    /** Cac khoa duoc ap dung khi duyet tung phan: ten truong, 'add:<i>', 'remove:<id>'. Bo trong = ap dung tat ca */
    fields: z.array(z.string()).optional(),
    review_note: optionalString(500),
  })
  .refine((d) => d.decision === 'approved' || !!d.review_note, {
    message: 'Vui lòng nhập lý do từ chối',
    path: ['review_note'],
  });
export type ProfileReviewInput = z.infer<typeof profileReviewSchema>;
