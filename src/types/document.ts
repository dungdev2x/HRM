import type { DateTimeString, Timestamps } from './common';

export const DOCUMENT_TEMPLATE_TYPES = ['labor_contract', 'probation_contract', 'appendix', 'decision', 'certificate', 'other'] as const;
export type DocumentTemplateType = (typeof DOCUMENT_TEMPLATE_TYPES)[number];
export const DOCUMENT_TEMPLATE_TYPE_LABELS: Record<DocumentTemplateType, string> = {
  labor_contract: 'Hợp đồng lao động',
  probation_contract: 'Hợp đồng thử việc',
  appendix: 'Phụ lục hợp đồng',
  decision: 'Quyết định',
  certificate: 'Giấy xác nhận',
  other: 'Khác',
};

/** Ban ghi bang document_templates (mau van ban co truong tron) */
export interface DocumentTemplate extends Timestamps {
  id: number;
  code: string;
  name: string;
  doc_type: DocumentTemplateType;
  body_html: string;
  description: string | null;
  is_active: boolean;
}

export interface DocumentTemplateWithStats extends DocumentTemplate {
  document_count: number;
}

export const GENERATED_DOCUMENT_STATUSES = ['draft', 'pending_signature', 'signed', 'cancelled'] as const;
export type GeneratedDocumentStatus = (typeof GENERATED_DOCUMENT_STATUSES)[number];
export const GENERATED_DOCUMENT_STATUS_LABELS: Record<GeneratedDocumentStatus, string> = {
  draft: 'Bản nháp',
  pending_signature: 'Chờ ký',
  signed: 'Đã ký',
  cancelled: 'Đã hủy',
};

/** Ban ghi bang generated_documents (van ban da tao tu mau) */
export interface GeneratedDocument extends Timestamps {
  id: number;
  template_id: number | null;
  employee_id: number;
  contract_id: number | null;
  title: string;
  rendered_html: string;
  status: GeneratedDocumentStatus;
  created_by: number | null;
  sent_at: DateTimeString | null;
  signed_at: DateTimeString | null;
  signer_name: string | null;
  signature_image: string | null;
  signer_ip: string | null;
  document_hash: string | null;
}

export interface GeneratedDocumentWithNames extends GeneratedDocument {
  employee_code: string;
  employee_name: string;
  template_name: string | null;
  doc_type: DocumentTemplateType | null;
  contract_no: string | null;
  creator_name: string | null;
}

/** Mo ta 1 truong tron hien canh trinh soan mau */
export interface MergeFieldDefinition {
  key: string;
  label: string;
  group: string;
}
