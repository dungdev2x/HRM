import { z } from 'zod';

/**
 * Cac schema zod dung chung.
 * Client (EntityForm) gui: chuoi rong -> null, so -> number, checkbox -> boolean.
 */

/** Chuoi bat buoc, tu cat khoang trang */
export const requiredString = (label: string, max = 255) =>
  z
    .string({ error: `${label} là bắt buộc` })
    .trim()
    .min(1, `${label} là bắt buộc`)
    .max(max, `${label} tối đa ${max} ký tự`);

/** Chuoi tuy chon, chuoi rong -> null */
export const optionalString = (max = 255) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .nullish()
    .transform((v) => (v ? v : null));

/** Ngay YYYY-MM-DD bat buoc */
export const requiredDate = (label: string) =>
  z.string({ error: `${label} là bắt buộc` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} không đúng định dạng ngày`);

/** Ngay YYYY-MM-DD tuy chon */
export const optionalDate = () =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không đúng định dạng')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? v : null));

/** Ngay gio 'YYYY-MM-DDTHH:mm' hoac 'YYYY-MM-DD HH:mm[:ss]' -> 'YYYY-MM-DD HH:mm:ss' */
export const optionalDateTime = () =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/, 'Ngày giờ không đúng định dạng')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? normalizeDateTime(v) : null));

export const requiredDateTime = (label: string) =>
  z
    .string({ error: `${label} là bắt buộc` })
    .regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/, `${label} không đúng định dạng`)
    .transform(normalizeDateTime);

/** Gio HH:mm hoac HH:mm:ss */
export const requiredTime = (label: string) =>
  z
    .string({ error: `${label} là bắt buộc` })
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, `${label} không đúng định dạng giờ`)
    .transform((v) => (v.length === 5 ? `${v}:00` : v));

export const optionalTime = () =>
  z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Giờ không đúng định dạng')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? (v.length === 5 ? `${v}:00` : v) : null));

/** So tien >= 0 */
export const money = (label = 'Số tiền') =>
  z.coerce.number({ error: `${label} phải là số` }).min(0, `${label} không được âm`);

export const optionalMoney = () =>
  z
    .preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().min(0, 'Không được âm').nullable())
    .optional()
    .transform((v) => v ?? null);

/** Id khoa ngoai bat buoc */
export const requiredId = (label: string) =>
  z.coerce.number({ error: `${label} là bắt buộc` }).int().positive(`${label} là bắt buộc`);

/** Id khoa ngoai tuy chon */
export const optionalId = () =>
  z
    .preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().positive().nullable())
    .optional()
    .transform((v) => v ?? null);

export const optionalEmail = () =>
  z
    .email('Email không hợp lệ')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? v.toLowerCase() : null));

export const bool = () => z.coerce.boolean().default(false);

/** Schema phe duyet / tu choi dung chung */
export const approvalDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reject_reason: optionalString(255),
  })
  .refine((d) => d.decision === 'approved' || !!d.reject_reason, {
    message: 'Vui lòng nhập lý do từ chối',
    path: ['reject_reason'],
  });
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

function normalizeDateTime(v: string): string {
  const s = v.replace('T', ' ');
  return s.length === 16 ? `${s}:00` : s;
}
