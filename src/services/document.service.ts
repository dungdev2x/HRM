import 'server-only';
import { createHash } from 'node:crypto';
import { deleteRow, execute, getPool, insertRow, paginate, query, queryOne, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { htmlToDocx, htmlToPdf, type SignatureBlock } from '@/lib/document/export';
import { sanitizeHtml } from '@/lib/document/html';
import { applyMergeFields, type MergeValues } from '@/lib/document/merge';
import { moneyToVietnameseWords } from '@/lib/document/number-words';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { formatDate, todayString } from '@/lib/format';
import { notifyEmployee, notifyUser } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { CONTRACT_TYPE_LABELS, GENDER_LABELS, type ContractType, type Gender, type Paginated, type SelectOption, type SessionUser } from '@/types';
import type { DocumentTemplate, DocumentTemplateWithStats, GeneratedDocumentStatus, GeneratedDocumentWithNames } from '@/types/document';
import type {
  CreateDocumentInput,
  DocumentPreviewInput,
  DocumentTemplateInput,
  SignDocumentInput,
  UpdateDocumentInput,
} from '@/validations/document';
import { getSettings } from './settings.service';

/* ============================ MAU VAN BAN ============================ */

export interface TemplateFilter {
  search?: string;
  doc_type?: string;
  is_active?: string;
}

const SELECT_TEMPLATE = `
  SELECT t.*, (SELECT COUNT(*) FROM generated_documents g WHERE g.template_id = t.id) AS document_count
  FROM document_templates t`;

export async function listTemplates(filter: TemplateFilter = {}): Promise<DocumentTemplateWithStats[]> {
  const w = new WhereBuilder();
  w.like(['t.code', 't.name'], filter.search);
  w.add('t.doc_type = ?', filter.doc_type);
  if (filter.is_active === '1' || filter.is_active === '0') w.raw('t.is_active = ?', Number(filter.is_active));
  return query<DocumentTemplateWithStats>(`${SELECT_TEMPLATE} ${w.sql()} ORDER BY t.doc_type, t.name`, w.params);
}

export async function getTemplate(id: number): Promise<DocumentTemplateWithStats> {
  const row = await queryOne<DocumentTemplateWithStats>(`${SELECT_TEMPLATE} WHERE t.id = ?`, [id]);
  if (!row) throw new NotFoundError('Mẫu văn bản');
  return row;
}

export async function templateOptions(): Promise<SelectOption[]> {
  const rows = await query<DocumentTemplate>('SELECT * FROM document_templates WHERE is_active = 1 ORDER BY name');
  return rows.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }));
}

export async function createTemplate(input: DocumentTemplateInput): Promise<number> {
  return insertRow('document_templates', { ...input, body_html: sanitizeHtml(input.body_html) });
}

export async function updateTemplate(id: number, input: DocumentTemplateInput): Promise<void> {
  await getTemplate(id);
  await updateRow('document_templates', id, { ...input, body_html: sanitizeHtml(input.body_html) });
}

export async function deleteTemplate(id: number): Promise<void> {
  await getTemplate(id);
  await deleteRow('document_templates', id);
}

/* ============================ TRUONG TRON ============================ */

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

function longDate(d: string): string {
  const [y, m, day] = d.split('-');
  return `ngày ${day} tháng ${m} năm ${y}`;
}

interface EmployeeMergeRow {
  id: number;
  employee_code: string;
  full_name: string;
  gender: Gender;
  date_of_birth: string | null;
  place_of_birth: string | null;
  nationality: string | null;
  national_id: string | null;
  national_id_issued_date: string | null;
  national_id_issued_place: string | null;
  tax_code: string | null;
  social_insurance_no: string | null;
  phone: string | null;
  email: string | null;
  current_address: string | null;
  permanent_address: string | null;
  hire_date: string;
  probation_end_date: string | null;
  base_salary: number;
  department_name: string | null;
  position_name: string | null;
}

interface ContractMergeRow {
  id: number;
  employee_id: number;
  contract_no: string;
  contract_type: ContractType;
  start_date: string;
  end_date: string | null;
  signed_date: string | null;
  base_salary: number;
  insurance_salary: number | null;
  salary_rate: number;
  working_hours_per_week: number;
  job_description: string | null;
  signer_name: string | null;
  signer_position: string | null;
}

/** Tap gia tri truong tron cho 1 nhan vien (va hop dong neu co) */
export async function buildMergeValues(employeeId: number | null, contractId: number | null, conn: Queryable = getPool()): Promise<MergeValues> {
  const company = await getSettings('company', conn);
  const today = todayString();
  const values: MergeValues = {
    'company.name': company['company.name'] ?? '',
    'company.address': company['company.address'] ?? '',
    'company.tax_code': company['company.tax_code'] ?? '',
    'company.phone': company['company.phone'] ?? '',
    today: formatDate(today),
    today_long: longDate(today),
  };
  // Nguoi dai dien mac dinh: nguoi giu chuc vu cap cao nhat
  const director = await queryOne<{ full_name: string; position_name: string }>(
    `SELECT e.full_name, p.name AS position_name FROM employees e JOIN positions p ON p.id = e.position_id
     WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated') ORDER BY p.level DESC, e.id LIMIT 1`,
    [],
    conn,
  );
  if (director) {
    values['company.representative'] = director.full_name;
    values['company.representative_position'] = director.position_name;
  }

  if (employeeId) {
    const e = await queryOne<EmployeeMergeRow>(
      `SELECT e.*, d.name AS department_name, p.name AS position_name FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN positions p ON p.id = e.position_id
       WHERE e.id = ?`,
      [employeeId],
      conn,
    );
    if (!e) throw new NotFoundError('Nhân viên');
    Object.assign(values, {
      'employee.full_name': e.full_name,
      'employee.employee_code': e.employee_code,
      'employee.gender': GENDER_LABELS[e.gender] ?? '',
      'employee.date_of_birth': e.date_of_birth ? formatDate(e.date_of_birth) : '',
      'employee.place_of_birth': e.place_of_birth ?? '',
      'employee.nationality': e.nationality ?? '',
      'employee.national_id': e.national_id ?? '',
      'employee.national_id_issued_date': e.national_id_issued_date ? formatDate(e.national_id_issued_date) : '',
      'employee.national_id_issued_place': e.national_id_issued_place ?? '',
      'employee.tax_code': e.tax_code ?? '',
      'employee.social_insurance_no': e.social_insurance_no ?? '',
      'employee.phone': e.phone ?? '',
      'employee.email': e.email ?? '',
      'employee.current_address': e.current_address ?? '',
      'employee.permanent_address': e.permanent_address ?? '',
      'employee.position': e.position_name ?? '',
      'employee.department': e.department_name ?? '',
      'employee.hire_date': formatDate(e.hire_date),
      'employee.base_salary': nf.format(Number(e.base_salary)),
      'employee.base_salary_words': moneyToVietnameseWords(Number(e.base_salary)),
      'employee.probation_end_date': e.probation_end_date ? formatDate(e.probation_end_date) : '',
    });
  }

  if (contractId) {
    const c = await queryOne<ContractMergeRow>(
      `SELECT c.*, s.full_name AS signer_name, sp.name AS signer_position FROM contracts c
       LEFT JOIN employees s ON s.id = c.signed_by LEFT JOIN positions sp ON sp.id = s.position_id
       WHERE c.id = ?`,
      [contractId],
      conn,
    );
    if (!c) throw new NotFoundError('Hợp đồng');
    if (employeeId && c.employee_id !== employeeId) throw new AppError('Hợp đồng không thuộc nhân viên đã chọn', 422, { contract_id: ['Hợp đồng không thuộc nhân viên đã chọn'] });
    Object.assign(values, {
      'contract.contract_no': c.contract_no,
      'contract.contract_type': CONTRACT_TYPE_LABELS[c.contract_type] ?? c.contract_type,
      'contract.start_date': formatDate(c.start_date),
      'contract.end_date': c.end_date ? formatDate(c.end_date) : 'Không xác định thời hạn',
      'contract.signed_date': c.signed_date ? formatDate(c.signed_date) : '',
      'contract.base_salary': nf.format(Number(c.base_salary)),
      'contract.base_salary_words': moneyToVietnameseWords(Number(c.base_salary)),
      'contract.insurance_salary': c.insurance_salary !== null ? nf.format(Number(c.insurance_salary)) : nf.format(Number(c.base_salary)),
      'contract.salary_rate': String(Number(c.salary_rate)),
      'contract.working_hours_per_week': String(Number(c.working_hours_per_week)),
      'contract.job_description': c.job_description ?? '',
    });
    if (c.signer_name) {
      values['company.representative'] = c.signer_name;
      values['company.representative_position'] = c.signer_position ?? values['company.representative_position'] ?? '';
    }
  }
  return values;
}

/** Tron du lieu vao mau roi loc HTML (gia tri da duoc escape) */
export async function renderDocumentHtml(bodyHtml: string, employeeId: number | null, contractId: number | null): Promise<string> {
  const values = await buildMergeValues(employeeId, contractId);
  return sanitizeHtml(applyMergeFields(bodyHtml, values));
}

export async function previewDocument(input: DocumentPreviewInput): Promise<string> {
  const body = input.body_html ?? (input.template_id ? (await getTemplate(input.template_id)).body_html : '');
  return renderDocumentHtml(body, input.employee_id, input.contract_id);
}

/* ============================ VAN BAN DA TAO ============================ */

const SELECT_DOCUMENT = `
  SELECT g.*, e.employee_code, e.full_name AS employee_name, t.name AS template_name, t.doc_type,
         c.contract_no, u.full_name AS creator_name
  FROM generated_documents g
  JOIN employees e ON e.id = g.employee_id
  LEFT JOIN document_templates t ON t.id = g.template_id
  LEFT JOIN contracts c ON c.id = g.contract_id
  LEFT JOIN users u ON u.id = g.created_by`;

export interface DocumentFilter {
  search?: string;
  status?: string;
  employee_id?: number;
  contract_id?: number;
}

/** Nguoi co quyen xem hop dong thay toan bo; nguoi khac chi thay van ban cua minh (tru ban nhap) */
export function canManageDocuments(user: SessionUser): boolean {
  return can(user.role, 'contracts', 'manage');
}

function canViewAll(user: SessionUser): boolean {
  return can(user.role, 'contracts', 'view');
}

export async function listDocuments(filter: DocumentFilter, user: SessionUser, page = 1, pageSize = 20): Promise<Paginated<GeneratedDocumentWithNames>> {
  const w = new WhereBuilder();
  w.like(['g.title', 'e.full_name', 'e.employee_code', 'c.contract_no'], filter.search);
  w.add('g.status = ?', filter.status);
  w.add('g.employee_id = ?', filter.employee_id);
  w.add('g.contract_id = ?', filter.contract_id);
  if (!canViewAll(user)) {
    w.raw("g.employee_id = ? AND g.status <> 'draft'", user.employee_id ?? -1);
  }
  const from = `FROM generated_documents g JOIN employees e ON e.id = g.employee_id LEFT JOIN contracts c ON c.id = g.contract_id`;
  return paginate<GeneratedDocumentWithNames>(
    `${SELECT_DOCUMENT} ${w.sql()} ORDER BY g.created_at DESC, g.id DESC`,
    `SELECT COUNT(*) ${from} ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getDocument(id: number, user: SessionUser): Promise<GeneratedDocumentWithNames> {
  const row = await queryOne<GeneratedDocumentWithNames>(`${SELECT_DOCUMENT} WHERE g.id = ?`, [id]);
  if (!row) throw new NotFoundError('Văn bản');
  if (!canViewAll(user)) {
    const own = user.employee_id !== null && row.employee_id === user.employee_id;
    if (!own || row.status === 'draft') throw new ForbiddenError('Bạn không có quyền xem văn bản này');
  }
  return row;
}

export async function createDocument(input: CreateDocumentInput, user: SessionUser): Promise<number> {
  const template = await getTemplate(input.template_id);
  if (!template.is_active) throw new AppError('Mẫu văn bản đã ngừng sử dụng', 422);
  const html = await renderDocumentHtml(template.body_html, input.employee_id, input.contract_id);
  const emp = await queryOne<{ full_name: string }>('SELECT full_name FROM employees WHERE id = ?', [input.employee_id]);
  return insertRow('generated_documents', {
    template_id: template.id,
    employee_id: input.employee_id,
    contract_id: input.contract_id,
    title: input.title ?? `${template.name} - ${emp?.full_name ?? ''}`.trim(),
    rendered_html: html,
    status: 'draft',
    created_by: user.id,
  });
}

async function getRaw(id: number): Promise<GeneratedDocumentWithNames> {
  const row = await queryOne<GeneratedDocumentWithNames>(`${SELECT_DOCUMENT} WHERE g.id = ?`, [id]);
  if (!row) throw new NotFoundError('Văn bản');
  return row;
}

function assertStatus(doc: GeneratedDocumentWithNames, allowed: GeneratedDocumentStatus[], message: string): void {
  if (!allowed.includes(doc.status)) throw new ConflictError(message);
}

export async function updateDocument(id: number, input: UpdateDocumentInput): Promise<void> {
  const doc = await getRaw(id);
  assertStatus(doc, ['draft'], 'Chỉ sửa được văn bản ở trạng thái nháp');
  await updateRow('generated_documents', id, { title: input.title, rendered_html: sanitizeHtml(input.rendered_html) });
}

export async function deleteDocument(id: number): Promise<void> {
  const doc = await getRaw(id);
  assertStatus(doc, ['draft', 'cancelled'], 'Chỉ xóa được văn bản nháp hoặc đã hủy');
  await deleteRow('generated_documents', id);
}

export async function sendForSignature(id: number): Promise<void> {
  const doc = await getRaw(id);
  assertStatus(doc, ['draft'], 'Văn bản không ở trạng thái nháp');
  const hasAccount = await queryOne<{ id: number }>('SELECT id FROM users WHERE employee_id = ? AND is_active = 1 LIMIT 1', [doc.employee_id]);
  if (!hasAccount) throw new AppError('Nhân viên chưa có tài khoản đăng nhập nên không thể ký trên hệ thống', 422);
  await execute("UPDATE generated_documents SET status = 'pending_signature', sent_at = NOW() WHERE id = ?", [id]);
  await notifyEmployee(doc.employee_id, {
    title: 'Có văn bản cần bạn ký',
    message: doc.title,
    link: `/contracts/documents/${id}`,
    type: 'approval',
  });
}

export async function cancelDocument(id: number): Promise<void> {
  const doc = await getRaw(id);
  assertStatus(doc, ['draft', 'pending_signature'], 'Không thể hủy văn bản đã ký');
  await execute("UPDATE generated_documents SET status = 'cancelled' WHERE id = ?", [id]);
}

export function documentHash(html: string): string {
  return createHash('sha256').update(html, 'utf8').digest('hex');
}

const normalizeName = (s: string): string => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

/** Nhan vien ky van ban (chu ky dien tu noi bo) */
export async function signDocument(id: number, input: SignDocumentInput, user: SessionUser, ip: string | null): Promise<void> {
  const doc = await getRaw(id);
  if (!user.employee_id || user.employee_id !== doc.employee_id) throw new ForbiddenError('Chỉ nhân viên được nêu trong văn bản mới được ký');
  assertStatus(doc, ['pending_signature'], 'Văn bản không ở trạng thái chờ ký');
  if (normalizeName(input.signer_name) !== normalizeName(doc.employee_name)) {
    throw new AppError('Họ tên xác nhận không khớp với họ tên trong hồ sơ', 422, { signer_name: [`Vui lòng nhập đúng: ${doc.employee_name}`] });
  }
  const result = await execute(
    `UPDATE generated_documents SET status = 'signed', signed_at = NOW(), signer_name = ?, signature_image = ?, signer_ip = ?, document_hash = ?
     WHERE id = ? AND status = 'pending_signature'`,
    [doc.employee_name, input.signature_image, ip, documentHash(doc.rendered_html), id],
  );
  if (result.affectedRows === 0) throw new ConflictError('Văn bản đã được ký hoặc thay đổi trạng thái');
  if (doc.created_by) {
    await notifyUser(doc.created_by, {
      title: `${doc.employee_name} đã ký văn bản`,
      message: doc.title,
      link: `/contracts/documents/${id}`,
      type: 'success',
    });
  }
}

/** Kiem tra van ban da ky con nguyen ven (noi dung khong bi sua sau khi ky) */
export function verifyDocument(doc: GeneratedDocumentWithNames): boolean | null {
  if (doc.status !== 'signed' || !doc.document_hash) return null;
  return documentHash(doc.rendered_html) === doc.document_hash;
}

function signatureBlock(doc: GeneratedDocumentWithNames): SignatureBlock | null {
  if (doc.status !== 'signed' || !doc.signed_at) return null;
  return { signerName: doc.signer_name ?? doc.employee_name, signedAt: doc.signed_at, image: doc.signature_image, hash: doc.document_hash };
}

export async function exportDocumentDocx(doc: GeneratedDocumentWithNames): Promise<Buffer> {
  return htmlToDocx(doc.rendered_html, doc.title, signatureBlock(doc));
}

export async function exportDocumentPdf(doc: GeneratedDocumentWithNames): Promise<Buffer> {
  return htmlToPdf(doc.rendered_html, doc.title, signatureBlock(doc));
}

/** Ten file an toan tu tieu de */
export function documentFileName(doc: GeneratedDocumentWithNames, ext: string): string {
  const base = doc.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${base || 'van-ban'}.${ext}`;
}
