'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { MERGE_FIELDS } from '@/lib/document/merge';
import type { SelectOption } from '@/types';
import { DOCUMENT_TEMPLATE_TYPE_LABELS, DOCUMENT_TEMPLATE_TYPES, type DocumentTemplate } from '@/types/document';
import { DOC_PROSE } from '../documents/DocumentPaper';

export interface TemplateEditorProps {
  template: DocumentTemplate | null;
  employees: SelectOption[];
}

interface Snippet {
  label: string;
  title: string;
  before: string;
  after: string;
}

/** Nut chen nhanh the HTML quanh doan dang chon */
const SNIPPETS: Snippet[] = [
  { label: 'B', title: 'In đậm', before: '<b>', after: '</b>' },
  { label: 'I', title: 'In nghiêng', before: '<i>', after: '</i>' },
  { label: 'U', title: 'Gạch chân', before: '<u>', after: '</u>' },
  { label: 'H1', title: 'Tiêu đề lớn (căn giữa)', before: '<h1 style="text-align:center">', after: '</h1>' },
  { label: 'H2', title: 'Tiêu đề mục', before: '<h2>', after: '</h2>' },
  { label: '¶', title: 'Đoạn văn', before: '<p>', after: '</p>' },
  { label: '≡', title: 'Đoạn căn giữa', before: '<p style="text-align:center">', after: '</p>' },
  { label: '•', title: 'Danh sách', before: '<ul>\n  <li>', after: '</li>\n</ul>' },
  { label: '1.', title: 'Danh sách đánh số', before: '<ol>\n  <li>', after: '</li>\n</ol>' },
  { label: '▦', title: 'Bảng 2 cột', before: '<table>\n  <tr><th>Cột 1</th><th>Cột 2</th></tr>\n  <tr><td>', after: '</td><td></td></tr>\n</table>' },
];

const GROUPS = Array.from(new Set(MERGE_FIELDS.map((f) => f.group)));

/** Trinh soan mau van ban: HTML + truong tron + xem truoc truc tiep voi nhan vien mau */
export function TemplateEditor({ template, employees }: TemplateEditorProps) {
  const router = useRouter();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [code, setCode] = useState(template?.code ?? '');
  const [name, setName] = useState(template?.name ?? '');
  const [docType, setDocType] = useState<string>(template?.doc_type ?? 'labor_contract');
  const [description, setDescription] = useState(template?.description ?? '');
  const [isActive, setIsActive] = useState(template?.is_active ?? true);
  const [body, setBody] = useState(template?.body_html ?? '<h1 style="text-align:center">TIÊU ĐỀ VĂN BẢN</h1>\n<p>Kính gửi: {{employee.full_name}}</p>\n');
  const [employeeId, setEmployeeId] = useState<string>(employees[0] ? String(employees[0].value) : '');
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Xem truoc (tre 500ms sau lan go cuoi)
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!body.trim()) {
        setPreview('');
        return;
      }
      const res = await apiRequest<{ html: string }>('/api/documents/preview', 'POST', {
        body_html: body,
        employee_id: employeeId ? Number(employeeId) : null,
      });
      setPreview(res.success ? res.data.html : `<p>${res.error}</p>`);
    }, 500);
    return () => clearTimeout(t);
  }, [body, employeeId]);

  function insert(before: string, after = ''): void {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const next = body.slice(0, s) + before + body.slice(s, e) + after + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = s + before.length + (e - s);
      el.setSelectionRange(pos, pos);
    });
  }

  async function onSubmit(ev: FormEvent): Promise<void> {
    ev.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    setNotice(null);
    const payload = { code, name, doc_type: docType, description: description || null, body_html: body, is_active: isActive };
    const res = template
      ? await apiRequest<{ id: number }>(`/api/document-templates/${template.id}`, 'PUT', payload)
      : await apiRequest<{ id: number }>('/api/document-templates', 'POST', payload);
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    if (!template) {
      router.push(`/contracts/templates/${res.data.id}`);
      return;
    }
    setNotice('Đã lưu mẫu văn bản');
    router.refresh();
  }

  const err = (k: string) => errors[k]?.map((m) => <p key={m} className="mt-1 text-xs text-red-600">{m}</p>);

  return (
    <form onSubmit={onSubmit} className="space-y-6" data-tour="template-editor">
      {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}
      {notice && <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      <section className="card grid gap-4 p-5 md:grid-cols-4">
        <div>
          <label className="label" htmlFor="tpl-code">Mã mẫu <span className="text-red-500">*</span></label>
          <input id="tpl-code" className="input font-mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="HDLD_XDTH" required />
          {err('code')}
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="tpl-name">Tên mẫu <span className="text-red-500">*</span></label>
          <input id="tpl-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          {err('name')}
        </div>
        <div>
          <label className="label">Loại văn bản</label>
          <SelectField
            value={docType}
            onChange={setDocType}
            clearable={false}
            options={DOCUMENT_TEMPLATE_TYPES.map((t) => ({ value: t, label: DOCUMENT_TEMPLATE_TYPE_LABELS[t] }))}
          />
        </div>
        <div className="md:col-span-3">
          <label className="label" htmlFor="tpl-desc">Mô tả</label>
          <input id="tpl-desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4" />
          Đang sử dụng
        </label>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card flex flex-col">
          <header className="flex flex-wrap items-center gap-1 border-b border-slate-200 px-3 py-2">
            {SNIPPETS.map((s) => (
              <button
                key={s.label}
                type="button"
                title={s.title}
                onClick={() => insert(s.before, s.after)}
                className="min-w-8 rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                {s.label}
              </button>
            ))}
            <span className="ml-auto text-xs text-slate-400">Nội dung HTML · {body.length.toLocaleString('vi-VN')} ký tự</span>
          </header>
          <textarea
            ref={ref}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            spellCheck={false}
            className="min-h-[520px] flex-1 resize-y rounded-b-lg border-0 p-3 font-mono text-xs leading-5 text-slate-800 focus:ring-0 focus:outline-none"
            aria-label="Nội dung mẫu (HTML)"
          />
          {err('body_html')}
          <details className="border-t border-slate-200 px-4 py-3 text-sm" open data-tour="merge-fields">
            <summary className="cursor-pointer font-medium text-slate-700">Trường trộn (bấm để chèn)</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {GROUPS.map((g) => (
                <div key={g}>
                  <p className="mb-1 text-xs font-semibold text-slate-400 uppercase">{g}</p>
                  <ul className="space-y-0.5">
                    {MERGE_FIELDS.filter((f) => f.group === g).map((f) => (
                      <li key={f.key}>
                        <button type="button" onClick={() => insert(`{{${f.key}}}`)} className="text-left text-xs hover:text-brand-700">
                          <code className="rounded bg-slate-100 px-1 text-[11px]">{`{{${f.key}}}`}</code> <span className="text-slate-500">{f.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Chỉ giữ các thẻ: b, i, u, p, br, h1–h3, ul, ol, li, table, tr, td, th, strong, em, span và căn lề (text-align).</p>
          </details>
        </section>

        <section className="card flex flex-col" data-tour="template-preview">
          <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-2">
            <span className="text-sm font-medium text-slate-700">Xem trước với nhân viên</span>
            <div className="min-w-56 flex-1">
              <SelectField value={employeeId} onChange={setEmployeeId} options={employees} placeholder="(không chọn — để trống trường nhân viên)" />
            </div>
          </header>
          <div className="max-h-[760px] flex-1 overflow-auto bg-slate-100 p-4">
            <div className={`mx-auto max-w-[210mm] bg-white p-8 shadow ${DOC_PROSE}`} dangerouslySetInnerHTML={{ __html: preview }} />
          </div>
          <p className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
            Trường chưa có dữ liệu hiển thị dạng <code>[employee.xxx]</code>. Nếu chọn hợp đồng khi tạo văn bản, các trường <code>contract.*</code> sẽ được điền.
          </p>
        </section>
      </div>

      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {saving ? 'Đang lưu...' : template ? 'Lưu mẫu' : 'Tạo mẫu'}
        </button>
        <Link href="/contracts/templates" className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
          Quay lại
        </Link>
      </div>
    </form>
  );
}
