import { z } from 'zod';
import { bool, optionalId, optionalString, requiredId, requiredString } from '@/lib/validation';
import { DOCUMENT_TEMPLATE_TYPES } from '@/types/document';

export const documentTemplateSchema = z.object({
  code: requiredString('Mã mẫu', 50)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9_-]+$/.test(v), 'Mã chỉ gồm chữ không dấu, số, gạch ngang, gạch dưới'),
  name: requiredString('Tên mẫu', 200),
  doc_type: z.enum(DOCUMENT_TEMPLATE_TYPES, { error: 'Loại văn bản không hợp lệ' }),
  description: optionalString(500),
  body_html: z.string({ error: 'Nội dung mẫu là bắt buộc' }).trim().min(1, 'Nội dung mẫu là bắt buộc').max(500000, 'Nội dung quá dài'),
  is_active: bool(),
});
export type DocumentTemplateInput = z.infer<typeof documentTemplateSchema>;

/** Xem truoc: dung mau co san (template_id) hoac noi dung dang soan (body_html) */
export const documentPreviewSchema = z
  .object({
    template_id: optionalId(),
    body_html: z.string().max(500000).nullish(),
    employee_id: optionalId(),
    contract_id: optionalId(),
  })
  .refine((d) => !!d.template_id || !!d.body_html, { message: 'Chọn mẫu hoặc nhập nội dung', path: ['template_id'] });
export type DocumentPreviewInput = z.infer<typeof documentPreviewSchema>;

export const createDocumentSchema = z.object({
  template_id: requiredId('Mẫu văn bản'),
  employee_id: requiredId('Nhân viên'),
  contract_id: optionalId(),
  title: optionalString(255),
});
export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

export const updateDocumentSchema = z.object({
  title: requiredString('Tiêu đề', 255),
  rendered_html: z.string().trim().min(1, 'Nội dung là bắt buộc').max(500000),
});
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;

export const signDocumentSchema = z.object({
  signature_image: z
    .string({ error: 'Vui lòng ký vào khung chữ ký' })
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, 'Chữ ký không hợp lệ')
    .max(700000, 'Ảnh chữ ký quá lớn'),
  signer_name: requiredString('Họ tên xác nhận', 150),
  agree: z.literal(true, { error: 'Bạn cần xác nhận đồng ý với nội dung văn bản' }),
});
export type SignDocumentInput = z.infer<typeof signDocumentSchema>;
