'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import type { SelectOption } from '@/types';
import {
  APPROVAL_REQUEST_TYPE_LABELS,
  APPROVAL_REQUEST_TYPES,
  APPROVER_TYPE_LABELS,
  APPROVER_TYPES,
  type ApprovalRequestType,
  type ApproverType,
} from '@/types/approval';

export interface EditorStep {
  name: string;
  approver_type: ApproverType;
  role_code: string;
  user_id: string;
  allow_self_skip: boolean;
}

export interface WorkflowEditorValue {
  request_type: ApprovalRequestType;
  name: string;
  description: string;
  condition_min_days: string;
  condition_min_amount: string;
  priority: string;
  is_active: boolean;
  steps: EditorStep[];
}

export interface WorkflowEditorProps {
  initial: WorkflowEditorValue;
  /** undefined = tao moi */
  workflowId?: number;
  roles: SelectOption[];
  users: SelectOption[];
}

const TYPE_OPTIONS: SelectOption[] = APPROVAL_REQUEST_TYPES.map((t) => ({ value: t, label: APPROVAL_REQUEST_TYPE_LABELS[t] }));
const APPROVER_OPTIONS: SelectOption[] = APPROVER_TYPES.map((t) => ({ value: t, label: APPROVER_TYPE_LABELS[t] }));

const NEW_STEP: EditorStep = { name: 'Quản lý trực tiếp', approver_type: 'direct_manager', role_code: '', user_id: '', allow_self_skip: true };

/** Trinh soan luong duyet: thong tin + cac buoc (them / xoa / doi thu tu) */
export function WorkflowEditor({ initial, workflowId, roles, users }: WorkflowEditorProps) {
  const router = useRouter();
  const [value, setValue] = useState<WorkflowEditorValue>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof WorkflowEditorValue>(key: K, v: WorkflowEditorValue[K]): void => setValue((prev) => ({ ...prev, [key]: v }));
  const setStep = (i: number, patch: Partial<EditorStep>): void =>
    setValue((prev) => ({ ...prev, steps: prev.steps.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) }));
  const move = (i: number, dir: -1 | 1): void =>
    setValue((prev) => {
      const steps = [...prev.steps];
      const j = i + dir;
      if (j < 0 || j >= steps.length) return prev;
      [steps[i], steps[j]] = [steps[j], steps[i]];
      return { ...prev, steps };
    });

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    const body = {
      request_type: value.request_type,
      name: value.name,
      description: value.description || null,
      condition_min_days: value.condition_min_days === '' ? null : Number(value.condition_min_days),
      condition_min_amount: value.condition_min_amount === '' ? null : Number(value.condition_min_amount),
      priority: Number(value.priority || 0),
      is_active: value.is_active,
      steps: value.steps.map((s) => ({
        name: s.name,
        approver_type: s.approver_type,
        role_code: s.approver_type === 'role' ? s.role_code || null : null,
        user_id: s.approver_type === 'specific_user' && s.user_id ? Number(s.user_id) : null,
        allow_self_skip: s.allow_self_skip,
      })),
    };
    const res = await apiRequest<{ id: number }>(workflowId ? `/api/approval-workflows/${workflowId}` : '/api/approval-workflows', workflowId ? 'PUT' : 'POST', body);
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    router.push('/approvals/workflows');
    router.refresh();
  }

  const err = (key: string) =>
    errors[key]?.map((m) => (
      <p key={m} className="mt-1 text-xs text-red-600">
        {m}
      </p>
    ));

  return (
    <form onSubmit={submit} className="space-y-6" data-tour="workflow-editor">
      {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}
      <section className="card space-y-4 p-5">
        <h2 className="text-base font-semibold text-slate-800">Thông tin luồng</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label">Loại đơn *</label>
            <SelectField options={TYPE_OPTIONS} value={value.request_type} onChange={(v) => set('request_type', v as ApprovalRequestType)} clearable={false} />
          </div>
          <div>
            <label className="label" htmlFor="wf-name">
              Tên luồng *
            </label>
            <input id="wf-name" className="input" value={value.name} onChange={(e) => set('name', e.target.value)} required />
            {err('name')}
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="wf-desc">
              Mô tả
            </label>
            <input id="wf-desc" className="input" value={value.description} onChange={(e) => set('description', e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="wf-days">
              Áp dụng khi số ngày từ
            </label>
            <input
              id="wf-days"
              type="number"
              step="0.5"
              min="0"
              className="input"
              value={value.condition_min_days}
              onChange={(e) => set('condition_min_days', e.target.value)}
              placeholder="Để trống = mọi đơn"
            />
            <p className="mt-1 text-xs text-slate-500">Dùng cho nghỉ phép, công tác. VD 3,5 = đơn từ 3,5 ngày trở lên.</p>
          </div>
          <div>
            <label className="label" htmlFor="wf-amount">
              Áp dụng khi số tiền từ (VNĐ)
            </label>
            <input
              id="wf-amount"
              type="number"
              step="1000"
              min="0"
              className="input"
              value={value.condition_min_amount}
              onChange={(e) => set('condition_min_amount', e.target.value)}
              placeholder="Để trống = mọi đơn"
            />
            <p className="mt-1 text-xs text-slate-500">Dùng cho đề nghị thanh toán, tạm ứng, công tác (chi phí dự kiến).</p>
          </div>
          <div>
            <label className="label" htmlFor="wf-priority">
              Độ ưu tiên
            </label>
            <input id="wf-priority" type="number" min="0" className="input" value={value.priority} onChange={(e) => set('priority', e.target.value)} />
            <p className="mt-1 text-xs text-slate-500">
              Nhiều luồng cùng khớp: luồng có điều kiện cụ thể hơn được chọn, sau đó tới độ ưu tiên cao hơn.
            </p>
          </div>
          <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
            <input type="checkbox" checked={value.is_active} onChange={(e) => set('is_active', e.target.checked)} className="h-4 w-4" />
            Đang sử dụng
          </label>
        </div>
      </section>

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">Các bước duyệt (theo thứ tự)</h2>
          <button
            type="button"
            onClick={() => set('steps', [...value.steps, { ...NEW_STEP, name: `Bước ${value.steps.length + 1}` }])}
            disabled={value.steps.length >= 10}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            + Thêm bước
          </button>
        </div>
        {err('steps')}
        <ol className="space-y-3" data-tour="workflow-steps">
          {value.steps.map((s, i) => (
            <li key={i} className="rounded-lg border border-slate-200 p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">{i + 1}</span>
                <input
                  aria-label={`Tên bước ${i + 1}`}
                  className="input flex-1"
                  value={s.name}
                  onChange={(e) => setStep(i, { name: e.target.value })}
                  required
                />
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30" aria-label="Lên">
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === value.steps.length - 1}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  aria-label="Xuống"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => set('steps', value.steps.filter((_, idx) => idx !== i))}
                  disabled={value.steps.length <= 1}
                  className="rounded p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-30"
                  aria-label="Xóa bước"
                >
                  ✕
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <label className="label">Người duyệt</label>
                  <SelectField
                    options={APPROVER_OPTIONS}
                    value={s.approver_type}
                    onChange={(v) => setStep(i, { approver_type: v as ApproverType })}
                    clearable={false}
                    searchable={false}
                  />
                </div>
                {s.approver_type === 'role' && (
                  <div>
                    <label className="label">Vai trò</label>
                    <SelectField options={roles} value={s.role_code} onChange={(v) => setStep(i, { role_code: v })} />
                    {err(`steps.${i}.role_code`)}
                  </div>
                )}
                {s.approver_type === 'specific_user' && (
                  <div>
                    <label className="label">Người dùng</label>
                    <SelectField options={users} value={s.user_id} onChange={(v) => setStep(i, { user_id: v })} />
                    {err(`steps.${i}.user_id`)}
                  </div>
                )}
                <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={s.allow_self_skip}
                    onChange={(e) => setStep(i, { allow_self_skip: e.target.checked })}
                    className="h-4 w-4"
                  />
                  Tự bỏ qua nếu không có người duyệt
                </label>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {s.approver_type === 'direct_manager' && 'Quản lý trực tiếp của người gửi; nếu không có thì trưởng phòng ban.'}
                {s.approver_type === 'department_head' && 'Trưởng phòng ban của người gửi; nếu chính là người gửi thì lên phòng ban cấp trên.'}
                {s.approver_type === 'role' && 'Bất kỳ người dùng nào thuộc vai trò này đều duyệt được (một người duyệt là đủ).'}
                {s.approver_type === 'specific_user' && 'Chỉ người dùng được chọn.'}{' '}
                Bỏ tích ô bên trên thì khi không xác định được người duyệt, đơn chuyển cho Phòng Nhân sự.
              </p>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {saving ? 'Đang lưu...' : 'Lưu luồng duyệt'}
        </button>
        <Link href="/approvals/workflows" className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
          Hủy
        </Link>
      </div>
    </form>
  );
}
