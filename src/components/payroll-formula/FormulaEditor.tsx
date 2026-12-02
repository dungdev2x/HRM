'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { buttonClass } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { compilePayrollComponents, type CompiledComponent } from '@/lib/formula';
import {
  FORMULA_COMPONENT_KIND_HINTS,
  FORMULA_COMPONENT_KIND_LABELS,
  FORMULA_COMPONENT_KINDS,
  type FormulaComponentKind,
  type PayrollFormulaComponent,
} from '@/types/payroll-formula';
import { FormulaReference } from './FormulaReference';

export interface FormulaEditorProps {
  versionId: number;
  /** null = them moi */
  component: PayrollFormulaComponent | null;
  allComponents: PayrollFormulaComponent[];
  defaultSortOrder: number;
  onClose: () => void;
}

interface Draft {
  code: string;
  name: string;
  kind: FormulaComponentKind;
  formula: string;
  is_taxable: boolean;
  is_insurable: boolean;
  sort_order: number;
  is_active: boolean;
  description: string;
}

/** Thoi gian cho sau lan go phim cuoi truoc khi kiem tra lai cong thuc */
const VALIDATE_DELAY_MS = 250;

interface LiveStatus {
  self: CompiledComponent | null;
  step: number | null;
  total: number;
}

/** Hien dong chua loi va gach chan doan bi loi */
function ErrorSnippet({ formula, start, end }: { formula: string; start: number; end: number }) {
  if (end <= start && start === 0) return null;
  const lineStart = formula.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const nl = formula.indexOf('\n', start);
  const lineEnd = nl === -1 ? formula.length : nl;
  const line = formula.slice(lineStart, lineEnd);
  const a = start - lineStart;
  const b = Math.min(Math.max(end, start + 1), lineEnd) - lineStart;
  return (
    <pre className="mt-1.5 overflow-x-auto rounded bg-white px-2 py-1 font-mono text-xs text-slate-700 ring-1 ring-red-100">
      {line.slice(0, a)}
      <mark className="rounded-sm bg-red-200 text-red-900 underline decoration-red-600 decoration-wavy">{line.slice(a, b) || ' '}</mark>
      {line.slice(b)}
    </pre>
  );
}

export function FormulaEditor({ versionId, component, allComponents, defaultSortOrder, onClose }: FormulaEditorProps) {
  const router = useRouter();
  const { toast } = useFeedback();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<Draft>(() =>
    component
      ? {
          code: component.code,
          name: component.name,
          kind: component.kind,
          formula: component.formula,
          is_taxable: component.is_taxable,
          is_insurable: component.is_insurable,
          sort_order: component.sort_order,
          is_active: component.is_active,
          description: component.description ?? '',
        }
      : {
          code: '',
          name: '',
          kind: 'earning',
          formula: '',
          is_taxable: true,
          is_insurable: false,
          sort_order: defaultSortOrder,
          is_active: true,
          description: '',
        },
  );
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const others = useMemo(() => allComponents.filter((c) => c.id !== component?.id), [allComponents, component]);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => setDraft((d) => ({ ...d, [key]: value }));

  // Kiem tra truc tiep khi go (debounce): bien dich ca bo voi ban nhap cua thanh phan dang sua
  useEffect(() => {
    const timer = setTimeout(() => {
      const code = draft.code.trim().toUpperCase() || 'THANH_PHAN_MOI';
      const compiled = compilePayrollComponents([
        ...others,
        { code, name: draft.name, kind: draft.kind, formula: draft.formula, is_taxable: draft.is_taxable, is_insurable: draft.is_insurable, is_active: true },
      ]);
      const self = compiled.components.find((c) => c.code === code && c.formula === draft.formula) ?? null;
      const idx = compiled.order.indexOf(code);
      setStatus({ self, step: idx >= 0 ? idx + 1 : null, total: compiled.order.length });
    }, VALIDATE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft.code, draft.formula, draft.kind, draft.name, draft.is_taxable, draft.is_insurable, others]);

  /** Chen doan van ban vao vi tri con tro cua o cong thuc */
  function insert(text: string): void {
    const el = textareaRef.current;
    const value = draft.formula;
    const startPos = el ? el.selectionStart : value.length;
    const endPos = el ? el.selectionEnd : value.length;
    const before = value.slice(0, startPos);
    const needsSpace = before.length > 0 && /[A-Za-z0-9_)]$/.test(before);
    const piece = `${needsSpace ? ' ' : ''}${text}`;
    const next = before + piece + value.slice(endPos);
    set('formula', next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const caret = startPos + piece.length;
      el.setSelectionRange(caret, caret);
    });
  }

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    const body = { ...draft, code: draft.code.trim().toUpperCase(), description: draft.description || null };
    const res = component
      ? await apiRequest(`/api/payroll/formulas/components/${component.id}`, 'PUT', body)
      : await apiRequest(`/api/payroll/formulas/versions/${versionId}/components`, 'POST', body);
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setFieldErrors(res.details ?? {});
      return;
    }
    toast(res.message ?? 'Đã lưu', 'success');
    router.refresh();
    onClose();
  }

  const self = status?.self;
  const err = self?.error ?? null;
  const fieldError = (name: string) =>
    fieldErrors[name]?.map((m) => (
      <p key={m} className="mt-1 text-xs text-red-600">
        {m}
      </p>
    ));

  return (
    <Dialog open onClose={onClose} className="relative z-50">
      <DialogBackdrop className="fixed inset-0 bg-slate-900/40" />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-start justify-center p-4 sm:p-6">
          <DialogPanel className="w-full max-w-5xl rounded-xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <DialogTitle className="text-base font-semibold text-slate-900">
                  {component ? `Sửa thành phần ${component.code}` : 'Thêm thành phần lương'}
                </DialogTitle>
                <p className="mt-0.5 text-sm text-slate-500">Công thức được kiểm tra ngay khi bạn gõ; chỉ lưu được khi hợp lệ.</p>
              </div>
              <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-5 w-5">
                  <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                </svg>
              </button>
            </div>

            <form onSubmit={onSubmit} className="grid gap-6 px-6 py-5 lg:grid-cols-5">
              <div className="space-y-4 lg:col-span-3">
                {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{formError}</div>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="fc-code">
                      Mã thành phần <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="fc-code"
                      className="input font-mono uppercase"
                      value={draft.code}
                      onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                      placeholder="VD: THUONG_CHUYEN_CAN"
                      maxLength={40}
                      required
                    />
                    <p className="mt-1 text-xs text-slate-500">Dùng làm tên biến khi thành phần khác tham chiếu tới.</p>
                    {fieldError('code')}
                  </div>
                  <div>
                    <label className="label" htmlFor="fc-name">
                      Tên hiển thị trên phiếu lương <span className="text-red-500">*</span>
                    </label>
                    <input id="fc-name" className="input" value={draft.name} onChange={(e) => set('name', e.target.value)} maxLength={150} required />
                    {fieldError('name')}
                  </div>
                  <div>
                    <label className="label">Loại</label>
                    <SelectField
                      options={FORMULA_COMPONENT_KINDS.map((k) => ({ value: k, label: FORMULA_COMPONENT_KIND_LABELS[k] }))}
                      value={draft.kind}
                      clearable={false}
                      onChange={(v) => v && set('kind', v as FormulaComponentKind)}
                    />
                    <p className="mt-1 text-xs text-slate-500">{FORMULA_COMPONENT_KIND_HINTS[draft.kind]}</p>
                  </div>
                  <div>
                    <label className="label" htmlFor="fc-order">
                      Thứ tự hiển thị
                    </label>
                    <input
                      id="fc-order"
                      type="number"
                      min={0}
                      className="input"
                      value={draft.sort_order}
                      onChange={(e) => set('sort_order', Number(e.target.value) || 0)}
                    />
                    <p className="mt-1 text-xs text-slate-500">Thứ tự tính do hệ thống tự xác định theo phụ thuộc.</p>
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="fc-formula">
                    Công thức <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="fc-formula"
                    ref={textareaRef}
                    rows={5}
                    spellCheck={false}
                    autoComplete="off"
                    className={`input font-mono text-[13px] leading-relaxed ${err ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : ''}`}
                    value={draft.formula}
                    onChange={(e) => set('formula', e.target.value)}
                    placeholder="VD: IF(SO_LAN_DI_MUON > 3, 200000, 0)"
                    required
                  />
                  {fieldError('formula')}
                  <div aria-live="polite" className="mt-2 min-h-16">
                    {!draft.formula.trim() ? (
                      <p className="text-xs text-slate-500">Nhập công thức hoặc chọn biến, hàm ở bảng tra cứu bên phải.</p>
                    ) : !status ? (
                      <p className="text-xs text-slate-400">Đang kiểm tra...</p>
                    ) : err ? (
                      <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                        <span className="font-medium">{err.end > err.start || err.start > 0 ? `Cột ${err.start + 1}: ` : ''}</span>
                        {err.message}
                        <ErrorSnippet formula={draft.formula} start={err.start} end={err.end} />
                      </div>
                    ) : (
                      <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                        <p className="font-medium">
                          Công thức hợp lệ
                          {status.step && draft.is_active ? ` — được tính ở bước ${status.step}/${status.total}` : ''}
                        </p>
                        {self && (self.variables.length > 0 || self.components.length > 0) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="text-emerald-700">Phụ thuộc:</span>
                            {self.variables.map((v) => (
                              <span key={v} className="rounded bg-white px-1.5 py-0.5 font-mono text-blue-700 ring-1 ring-blue-100">
                                {v}
                              </span>
                            ))}
                            {self.components.map((v) => (
                              <span key={v} className="rounded bg-white px-1.5 py-0.5 font-mono text-violet-700 ring-1 ring-violet-100">
                                {v}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={draft.is_active} onChange={(e) => set('is_active', e.target.checked)} />
                    Đang sử dụng
                  </label>
                  {draft.kind === 'earning' && (
                    <>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={draft.is_taxable} onChange={(e) => set('is_taxable', e.target.checked)} />
                        Chịu thuế TNCN
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={draft.is_insurable} onChange={(e) => set('is_insurable', e.target.checked)} />
                        Tính vào lương đóng BHXH
                      </label>
                    </>
                  )}
                </div>

                <div>
                  <label className="label" htmlFor="fc-desc">
                    Diễn giải
                  </label>
                  <textarea id="fc-desc" rows={2} className="input" value={draft.description} onChange={(e) => set('description', e.target.value)} maxLength={500} placeholder="Căn cứ / quy chế áp dụng" />
                </div>

                <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
                  <button type="submit" className={buttonClass('primary', 'md')} disabled={saving || Boolean(err)}>
                    {saving ? 'Đang lưu...' : component ? 'Lưu thay đổi' : 'Thêm thành phần'}
                  </button>
                  <button type="button" className={buttonClass('secondary', 'md')} onClick={onClose}>
                    Hủy
                  </button>
                </div>
              </div>

              <div className="border-slate-200 lg:col-span-2 lg:border-l lg:pl-6">
                <p className="mb-2 text-sm font-semibold text-slate-700">Tra cứu</p>
                <FormulaReference compact onInsert={insert} components={others.filter((c) => c.is_active).map((c) => ({ code: c.code, name: c.name }))} />
              </div>
            </form>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
