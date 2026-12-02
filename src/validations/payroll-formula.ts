import { z } from 'zod';
import { COMPONENT_CODE_PATTERN } from '@/lib/formula/engine';
import { MAX_FORMULA_LENGTH } from '@/lib/formula/parser';
import { bool, optionalId, optionalString, requiredDate, requiredId, requiredString } from '@/lib/validation';
import { FORMULA_COMPONENT_KINDS } from '@/types/payroll-formula';

export const formulaVersionSchema = z.object({
  name: requiredString('Tên phiên bản', 150),
  effective_from: requiredDate('Ngày áp dụng'),
  note: optionalString(500),
  /** Sao chep thanh phan tu phien ban nay (chi dung khi tao moi) */
  copy_from_id: optionalId(),
});
export type FormulaVersionInput = z.infer<typeof formulaVersionSchema>;

const componentCode = z
  .string({ error: 'Mã thành phần là bắt buộc' })
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(COMPONENT_CODE_PATTERN, 'Mã gồm 2–40 ký tự IN HOA không dấu, chữ số hoặc "_", bắt đầu bằng chữ cái'));

const formulaText = z
  .string({ error: 'Công thức là bắt buộc' })
  .trim()
  .min(1, 'Công thức là bắt buộc')
  .max(MAX_FORMULA_LENGTH, `Công thức tối đa ${MAX_FORMULA_LENGTH} ký tự`);

export const formulaComponentSchema = z.object({
  code: componentCode,
  name: requiredString('Tên thành phần', 150),
  kind: z.enum(FORMULA_COMPONENT_KINDS, { error: 'Loại thành phần không hợp lệ' }),
  formula: formulaText,
  is_taxable: bool(),
  is_insurable: bool(),
  sort_order: z.coerce.number().int().min(0).max(100000).default(0),
  is_active: z.coerce.boolean().default(true),
  description: optionalString(500),
});
export type FormulaComponentInput = z.infer<typeof formulaComponentSchema>;

/** Kiem tra bo cong thuc nhap (chua luu) */
export const formulaValidateSchema = z.object({
  components: z
    .array(
      z.object({
        code: z.string().trim().max(40).transform((v) => v.toUpperCase()),
        formula: z.string().max(MAX_FORMULA_LENGTH),
        is_active: z.boolean().optional(),
      }),
    )
    .max(200),
});
export type FormulaValidateInput = z.infer<typeof formulaValidateSchema>;

export const formulaPreviewSchema = z.object({
  version_id: requiredId('Phiên bản'),
  period_id: requiredId('Kỳ lương'),
  employee_id: requiredId('Nhân viên'),
});
export type FormulaPreviewInput = z.infer<typeof formulaPreviewSchema>;
