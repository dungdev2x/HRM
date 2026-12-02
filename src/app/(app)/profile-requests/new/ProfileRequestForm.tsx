'use client';

import Link from 'next/link';
import { DatePicker } from '@/components/ui/DatePicker';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { formatDate } from '@/lib/format';
import { toOptions } from '@/types/common';
import {
  DEPENDENT_RELATIONSHIP_LABELS,
  EDUCATION_LEVEL_LABELS,
  MARITAL_STATUS_LABELS,
  type DependentRelationship,
} from '@/types/employee';
import { PROFILE_FIELD_LABELS, type DependentDraft, type ProfileEditableField } from '@/types/selfservice';

interface CurrentDependent {
  id: number;
  full_name: string;
  relationship: DependentRelationship;
  date_of_birth: string | null;
}

export interface ProfileRequestFormProps {
  current: Record<ProfileEditableField, string | null>;
  dependents: CurrentDependent[];
}

interface FieldDef {
  name: ProfileEditableField;
  type: 'text' | 'email' | 'select';
  options?: { value: string; label: string }[];
  wide?: boolean;
}

const GROUPS: { title: string; fields: FieldDef[] }[] = [
  {
    title: 'Liên hệ & địa chỉ',
    fields: [
      { name: 'phone', type: 'text' },
      { name: 'personal_email', type: 'email' },
      { name: 'current_address', type: 'text', wide: true },
      { name: 'permanent_address', type: 'text', wide: true },
    ],
  },
  {
    title: 'Liên hệ khẩn cấp',
    fields: [
      { name: 'emergency_contact_name', type: 'text' },
      { name: 'emergency_contact_phone', type: 'text' },
      { name: 'emergency_contact_relation', type: 'text' },
    ],
  },
  {
    title: 'Ngân hàng & thuế',
    fields: [
      { name: 'bank_name', type: 'text' },
      { name: 'bank_account_no', type: 'text' },
      { name: 'bank_account_name', type: 'text' },
      { name: 'tax_code', type: 'text' },
    ],
  },
  {
    title: 'Thông tin cá nhân khác',
    fields: [
      { name: 'marital_status', type: 'select', options: toOptions(MARITAL_STATUS_LABELS).map((o) => ({ value: String(o.value), label: o.label })) },
      { name: 'education_level', type: 'select', options: toOptions(EDUCATION_LEVEL_LABELS).map((o) => ({ value: String(o.value), label: o.label })) },
      { name: 'major', type: 'text' },
    ],
  },
];

const EMPTY_DEPENDENT: DependentDraft = {
  full_name: '',
  relationship: 'child',
  date_of_birth: null,
  national_id: null,
  tax_code: null,
  is_tax_dependent: true,
  deduction_from: null,
};

const RELATION_OPTIONS = toOptions(DEPENDENT_RELATIONSHIP_LABELS).map((o) => ({ value: String(o.value), label: o.label }));

/** Hien gia tri cu de doi chieu (select hien nhan, khong hien ma) */
function displayValue(def: FieldDef, value: string | null): string {
  if (!value) return '(trống)';
  return def.options?.find((o) => o.value === value)?.label ?? value;
}

export function ProfileRequestForm({ current, dependents }: ProfileRequestFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(current).map(([k, v]) => [k, v ?? ''])),
  );
  const [removeIds, setRemoveIds] = useState<number[]>([]);
  const [newDeps, setNewDeps] = useState<DependentDraft[]>([]);
  const [reason, setReason] = useState('');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isChanged = (f: ProfileEditableField): boolean => (values[f] ?? '').trim() !== (current[f] ?? '');
  const changedFields = (Object.keys(current) as ProfileEditableField[]).filter((f) => f !== 'avatar_url' && isChanged(f));
  const totalChanges = changedFields.length + removeIds.length + newDeps.length;

  function setDep(i: number, patch: Partial<DependentDraft>): void {
    setNewDeps((list) => list.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));
  }

  async function upload(file: File | undefined): Promise<void> {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/uploads', { method: 'POST', body: fd }).then((r) => r.json() as Promise<{ success: boolean; data?: { url: string }; error?: string }>);
    setUploading(false);
    if (res.success && res.data) setAttachment(res.data.url);
    else setError(res.error ?? 'Tải file thất bại');
  }

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (totalChanges === 0) {
      setError('Bạn chưa thay đổi thông tin nào');
      return;
    }
    if (newDeps.some((d) => !d.full_name.trim())) {
      setError('Vui lòng nhập họ tên cho người phụ thuộc mới');
      return;
    }
    setSaving(true);
    const res = await apiRequest<{ id: number }>('/api/profile-requests', 'POST', {
      changes: Object.fromEntries(changedFields.map((f) => [f, values[f]?.trim() || null])),
      dependents_add: newDeps,
      dependents_remove: removeIds,
      reason: reason || null,
      attachment_url: attachment,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.details ? `${res.error}: ${Object.values(res.details).flat().join('; ')}` : res.error);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    router.push(`/profile-requests/${res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 pb-20" data-tour="profile-request-form">
      {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {GROUPS.map((g) => (
        <section key={g.title} className="card">
          <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">{g.title}</h2>
          <div className="grid gap-4 p-5 md:grid-cols-2">
            {g.fields.map((def) => {
              const changed = isChanged(def.name);
              return (
                <div key={def.name} className={def.wide ? 'md:col-span-2' : ''}>
                  <label className="label" htmlFor={`pf-${def.name}`}>
                    {PROFILE_FIELD_LABELS[def.name]}
                    {changed && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 uppercase">Đã sửa</span>}
                  </label>
                  {def.type === 'select' ? (
                    <SelectField
                      id={`pf-${def.name}`}
                      options={def.options ?? []}
                      value={values[def.name] ?? ''}
                      onChange={(v) => setValues((s) => ({ ...s, [def.name]: v }))}
                    />
                  ) : (
                    <input
                      id={`pf-${def.name}`}
                      type={def.type}
                      className={`input ${changed ? 'border-amber-400 ring-2 ring-amber-100' : ''}`}
                      value={values[def.name] ?? ''}
                      onChange={(e) => setValues((s) => ({ ...s, [def.name]: e.target.value }))}
                    />
                  )}
                  {changed && (
                    <p className="mt-1 text-xs text-slate-500">
                      Hiện tại: <span className="line-through">{displayValue(def, current[def.name])}</span>
                      <button type="button" className="ml-2 text-brand-700 hover:underline" onClick={() => setValues((s) => ({ ...s, [def.name]: current[def.name] ?? '' }))}>
                        Hoàn tác
                      </button>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="card">
        <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">Người phụ thuộc (giảm trừ gia cảnh)</h2>
        <div className="space-y-4 p-5">
          {dependents.length === 0 ? (
            <p className="text-sm text-slate-400">Bạn chưa đăng ký người phụ thuộc nào.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {dependents.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                  <span className={removeIds.includes(d.id) ? 'text-slate-400 line-through' : 'text-slate-700'}>
                    {d.full_name} · {DEPENDENT_RELATIONSHIP_LABELS[d.relationship]}
                    {d.date_of_birth && <span className="text-slate-400"> · {formatDate(d.date_of_birth)}</span>}
                  </span>
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300"
                      checked={removeIds.includes(d.id)}
                      onChange={(e) => setRemoveIds((ids) => (e.target.checked ? [...ids, d.id] : ids.filter((x) => x !== d.id)))}
                    />
                    Ngừng giảm trừ
                  </label>
                </li>
              ))}
            </ul>
          )}
          {newDeps.map((d, i) => (
            <div key={i} className="grid gap-3 rounded-md border border-dashed border-brand-300 bg-brand-50/40 p-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <label className="label">Họ tên *</label>
                <input className="input" value={d.full_name} onChange={(e) => setDep(i, { full_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Quan hệ</label>
                <SelectField options={RELATION_OPTIONS} value={d.relationship} clearable={false} onChange={(v) => setDep(i, { relationship: v as DependentRelationship })} />
              </div>
              <div>
                <label className="label">Ngày sinh</label>
                <DatePicker value={d.date_of_birth ?? ''} onChange={(v) => setDep(i, { date_of_birth: v || null })} max={new Date().toISOString().slice(0, 10)} />
              </div>
              <div>
                <label className="label">Số CCCD hoặc định danh</label>
                <input className="input" value={d.national_id ?? ''} onChange={(e) => setDep(i, { national_id: e.target.value || null })} />
              </div>
              <div>
                <label className="label">MST người phụ thuộc</label>
                <input className="input" value={d.tax_code ?? ''} onChange={(e) => setDep(i, { tax_code: e.target.value || null })} />
              </div>
              <div>
                <label className="label">Giảm trừ từ ngày</label>
                <DatePicker value={d.deduction_from ?? ''} onChange={(v) => setDep(i, { deduction_from: v || null })} />
              </div>
              <div className="flex items-end">
                <button type="button" onClick={() => setNewDeps((l) => l.filter((_, idx) => idx !== i))} className="text-sm text-red-600 hover:underline">
                  Bỏ người này
                </button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setNewDeps((l) => [...l, { ...EMPTY_DEPENDENT }])} className="text-sm font-medium text-brand-700 hover:underline">
            + Thêm người phụ thuộc
          </button>
        </div>
      </section>

      <section className="card">
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label" htmlFor="pf-reason">
              Lý do hoặc ghi chú gửi phòng Nhân sự
            </label>
            <textarea id="pf-reason" className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Đổi tài khoản nhận lương sang ngân hàng mới" />
          </div>
          <div className="md:col-span-2">
            <label className="label">Giấy tờ chứng minh (tùy chọn)</label>
            <input
              type="file"
              disabled={uploading}
              onChange={(e) => upload(e.target.files?.[0])}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
            />
            {uploading && <p className="mt-1 text-xs text-slate-500">Đang tải lên...</p>}
            {attachment && (
              <p className="mt-1 text-xs">
                <a href={attachment} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                  Xem file đã tải
                </a>
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-6 py-3">
          <span className="mr-auto text-sm text-slate-600">
            <strong className="text-slate-900">{totalChanges}</strong> thay đổi sẽ được gửi duyệt
          </span>
          <Link href="/profile-requests" className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
            Hủy
          </Link>
          <button
            type="submit"
            disabled={saving || uploading || totalChanges === 0}
            className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? 'Đang gửi...' : 'Gửi đề nghị'}
          </button>
        </div>
      </div>
    </form>
  );
}
