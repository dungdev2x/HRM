import { z } from 'zod';

/**
 * So tuy chon: '' / undefined / null -> null (khong bi z.coerce chuyen null thanh 0).
 * @param inner schema so ap dung khi co gia tri, vd z.number().int().min(1).max(5)
 */
export function nullableNumber(inner: z.ZodNumber) {
  return z
    .preprocess((v) => (v === '' || v === undefined || v === null ? null : Number(v)), inner.nullable())
    .optional()
    .transform((v) => v ?? null);
}
