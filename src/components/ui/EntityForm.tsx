'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';
import type { SelectOption } from '@/types';
import { useT } from '@/components/providers/UiPrefsProvider';
import { DatePicker } from './DatePicker';
import { SelectField } from './SelectField';

export type FieldType =
  | 'text'
  | 'email'
  | 'password'
  | 'number'
  | 'money'
  | 'date'
  | 'datetime-local'
  | 'time'
  | 'month'
  | 'textarea'
  | 'select'
  | 'checkbox'
  | 'url'
  /** Chon file -> tai len /api/uploads, gia tri la URL file */
  | 'file';

/** Cau hinh 1 truong trong form */
export interface FormFieldConfig {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: SelectOption[];
  placeholder?: string;
  helpText?: string;
  /** So cot chiem trong luoi 2 cot (2 = full width) */
  colSpan?: 1 | 2;
  step?: number | string;
  min?: number | string;
  max?: number | string;
  disabled?: boolean;
  rows?: number;
}

/** Nhom truong co tieu de */
export interface FormSection {
  title?: string;
  fields: FormFieldConfig[];
}

export interface EntityFormProps {
  sections: FormSection[];
  /** Gia tri ban dau (khi sua) */
  initialValues?: Record<string, unknown>;
  /** Endpoint API, vd '/api/departments' hoac '/api/departments/5' */
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH';
  /** Duong dan chuyen toi sau khi luu; co the chua ':id' de thay bang id tra ve */
  redirectTo?: string;
  submitLabel?: string;
  cancelHref?: string;
  /** Gia tri co dinh luon gui kem (vd employee_id) */
  extraValues?: Record<string, unknown>;
  successMessage?: string;
  /** Goi sau khi luu thanh cong (khi khong co redirectTo), vd dong modal */
  onSuccess?: (data: unknown, message?: string) => void;
  /** Hien nut Huy dang button (vd dong modal) thay cho cancelHref */
  onCancel?: () => void;
}

function toInputValue(value: unknown, type: FieldType): string {
  if (value === null || value === undefined) return '';
  if (type === 'datetime-local' && typeof value === 'string') return value.replace(' ', 'T').slice(0, 16);
  if (type === 'time' && typeof value === 'string') return value.slice(0, 5);
  if (type === 'date' && typeof value === 'string') return value.slice(0, 10);
  return String(value);
}

/** Form tao/sua dung chung, gui JSON toi API va hien thi loi validate */
export function EntityForm({
  sections,
  initialValues = {},
  endpoint,
  method,
  redirectTo,
  submitLabel,
  cancelHref,
  extraValues,
  successMessage,
  onSuccess,
  onCancel,
}: EntityFormProps) {
  const router = useRouter();
  const t = useT();
  const allFields = sections.flatMap((s) => s.fields);
  const [values, setValues] = useState<Record<string, string | boolean>>(() => {
    const init: Record<string, string | boolean> = {};
    for (const f of allFields) {
      init[f.name] = f.type === 'checkbox' ? Boolean(initialValues[f.name]) : toInputValue(initialValues[f.name], f.type);
    }
    return init;
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setValue = (name: string, value: string | boolean) => setValues((prev) => ({ ...prev, [name]: value }));

  function buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = { ...extraValues };
    for (const f of allFields) {
      const v = values[f.name];
      if (f.type === 'checkbox') payload[f.name] = Boolean(v);
      else if (v === '' || v === undefined) payload[f.name] = null;
      else if (f.type === 'number' || f.type === 'money') payload[f.name] = Number(v);
      else payload[f.name] = v;
    }
    return payload;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setErrors({});
    setFormError(null);
    setNotice(null);
    const res = await apiRequest<{ id?: number }>(endpoint, method, buildPayload());
    setSubmitting(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    if (redirectTo) {
      const id = res.data && typeof res.data === 'object' && 'id' in res.data ? String(res.data.id) : '';
      router.push(redirectTo.replace(':id', id));
      router.refresh();
    } else if (onSuccess) {
      onSuccess(res.data, successMessage ?? res.message);
      router.refresh();
    } else {
      setNotice(successMessage ?? res.message ?? t('common.saved'));
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}
      {notice && <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
      {sections.map((section, si) => (
        <fieldset key={si} className="space-y-4">
          {section.title && <legend className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">{section.title}</legend>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {section.fields.map((f) => (
              <div key={f.name} className={f.colSpan === 2 || f.type === 'textarea' ? 'md:col-span-2' : ''}>
                {f.type === 'checkbox' ? (
                  <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(values[f.name])}
                      onChange={(e) => setValue(f.name, e.target.checked)}
                      disabled={f.disabled}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    {f.label}
                  </label>
                ) : (
                  <>
                    <label className="label" htmlFor={`f-${f.name}`}>
                      {f.label}
                      {f.required && <span className="text-red-500"> *</span>}
                    </label>
                    <FieldInput field={f} value={String(values[f.name] ?? '')} onChange={(v) => setValue(f.name, v)} />
                  </>
                )}
                {f.helpText && <p className="mt-1 text-xs text-slate-500">{f.helpText}</p>}
                {errors[f.name]?.map((msg) => (
                  <p key={msg} className="mt-1 text-xs text-red-600">
                    {msg}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {submitting ? t('common.saving') : (submitLabel ?? t('common.save'))}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            {t('common.cancel')}
          </button>
        )}
        {cancelHref && !onCancel && (
          <Link href={cancelHref} className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
            {t('common.cancel')}
          </Link>
        )}
      </div>
    </form>
  );
}

function FileInput({ field, value, onChange }: { field: FormFieldConfig; value: string; onChange: (v: string) => void }) {
  const t = useT();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/uploads', { method: 'POST', body: fd });
      const json = (await res.json()) as { success: boolean; data?: { url: string }; error?: string };
      if (json.success && json.data) onChange(json.data.url);
      else setError(json.error ?? t('upload.failed'));
    } catch {
      setError(t('upload.failed'));
    }
    setUploading(false);
  }
  return (
    <div className="space-y-1">
      <input
        id={`f-${field.name}`}
        type="file"
        disabled={field.disabled || uploading}
        onChange={(e) => onFile(e.target.files?.[0])}
        className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
      />
      {uploading && <p className="text-xs text-slate-500">{t('upload.uploading')}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {value && (
        <p className="text-xs">
          <a href={value} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
            {t('upload.view')}
          </a>{' '}
          <button type="button" className="ml-2 text-red-600" onClick={() => onChange('')}>
            {t('upload.remove')}
          </button>
        </p>
      )}
    </div>
  );
}

function FieldInput({ field, value, onChange }: { field: FormFieldConfig; value: string; onChange: (v: string) => void }) {
  const common = {
    id: `f-${field.name}`,
    name: field.name,
    required: field.required,
    disabled: field.disabled,
    placeholder: field.placeholder,
    className: 'input',
  };
  if (field.type === 'textarea') {
    return <textarea {...common} rows={field.rows ?? 3} value={value} onChange={(e) => onChange(e.target.value)} />;
  }
  if (field.type === 'file') {
    return <FileInput field={field} value={value} onChange={onChange} />;
  }
  if (field.type === 'date' || field.type === 'month') {
    return (
      <DatePicker
        id={common.id}
        mode={field.type}
        value={value}
        onChange={onChange}
        disabled={field.disabled}
        placeholder={field.placeholder}
        min={field.min !== undefined ? String(field.min) : undefined}
        max={field.max !== undefined ? String(field.max) : undefined}
        clearable={!field.required}
      />
    );
  }
  if (field.type === 'select') {
    return (
      <SelectField
        id={common.id}
        options={field.options ?? []}
        value={value}
        onChange={onChange}
        disabled={field.disabled}
        placeholder={field.placeholder}
        clearable={!field.required}
      />
    );
  }
  const type = field.type === 'money' ? 'number' : field.type;
  return (
    <input
      {...common}
      type={type}
      value={value}
      step={field.step ?? (field.type === 'money' ? 1000 : field.type === 'number' ? 'any' : undefined)}
      min={field.min ?? (field.type === 'money' ? 0 : undefined)}
      max={field.max}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
