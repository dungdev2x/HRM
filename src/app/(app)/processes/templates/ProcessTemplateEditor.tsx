'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import type { SelectOption } from '@/types';
import {
  PROCESS_ASSIGNEE_TYPE_HINTS,
  PROCESS_ASSIGNEE_TYPE_LABELS,
  PROCESS_ASSIGNEE_TYPES,
  PROCESS_CATEGORIES,
  PROCESS_CATEGORY_COLORS,
  PROCESS_CATEGORY_LABELS,
  PROCESS_STEP_TYPE_LABELS,
  PROCESS_STEP_TYPES,
  type ProcessAssigneeType,
  type ProcessCategory,
  type ProcessStepType,
} from '@/types/process';

export interface EditorStep {
  name: string;
  description: string;
  checklist: string;
  step_type: ProcessStepType;
  assignee_type: ProcessAssigneeType;
  assignee_role: string;
  assignee_user_id: string;
  duration_days: string;
  is_required: boolean;
}

export interface EditorMeta {
  code: string;
  name: string;
  category: ProcessCategory;
  description: string;
  color: string;
  is_active: boolean;
}

interface Props {
  templateId?: number;
  initialMeta: EditorMeta;
  initialSteps: EditorStep[];
  roles: SelectOption[];
  users: SelectOption[];
}

type KeyedStep = EditorStep & { key: number };

let seq = 0;
const nextKey = () => ++seq;

const EMPTY_STEP: EditorStep = {
  name: '',
  description: '',
  checklist: '',
  step_type: 'task',
  assignee_type: 'role',
  assignee_role: '',
  assignee_user_id: '',
  duration_days: '1',
  is_required: true,
};

const CATEGORY_OPTIONS: SelectOption[] = PROCESS_CATEGORIES.map((c) => ({ value: c, label: PROCESS_CATEGORY_LABELS[c] }));
const STEP_TYPE_OPTIONS: SelectOption[] = PROCESS_STEP_TYPES.map((t) => ({ value: t, label: PROCESS_STEP_TYPE_LABELS[t] }));
const ASSIGNEE_OPTIONS: SelectOption[] = PROCESS_ASSIGNEE_TYPES.map((t) => ({ value: t, label: PROCESS_ASSIGNEE_TYPE_LABELS[t] }));

function FieldError({ errors, name }: { errors: Record<string, string[]>; name: string }) {
  const e = errors[name];
  return e?.length ? <p className="mt-1 text-xs text-red-600">{e[0]}</p> : null;
}

function IconBtn({ label, d, onClick, disabled, danger }: { label: string; d: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-30 ${
        danger ? 'text-red-500 hover:bg-red-50' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  );
}

/** Trinh soan thao mau quy trinh: thong tin chung + danh sach buoc (them / xoa / doi thu tu) + xem truoc luong */
export function ProcessTemplateEditor({ templateId, initialMeta, initialSteps, roles, users }: Props) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [meta, setMeta] = useState<EditorMeta>(initialMeta);
  const [steps, setSteps] = useState<KeyedStep[]>(() =>
    (initialSteps.length ? initialSteps : [EMPTY_STEP]).map((s) => ({ ...s, key: nextKey() })),
  );
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setMetaField = <K extends keyof EditorMeta>(k: K, v: EditorMeta[K]) => setMeta((m) => ({ ...m, [k]: v }));
  const updateStep = (i: number, patch: Partial<EditorStep>) => setSteps((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, dir: -1 | 1) =>
    setSteps((list) => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const addStep = (at?: number) =>
    setSteps((list) => {
      const next = [...list];
      next.splice(at ?? list.length, 0, { ...EMPTY_STEP, key: nextKey() });
      return next;
    });
  async function removeStep(i: number) {
    const s = steps[i];
    if (s.name.trim()) {
      const ok = await confirm({ title: 'Xóa bước', description: `Bước “${s.name}” sẽ bị xóa khỏi mẫu quy trình.`, confirmLabel: 'Xóa', tone: 'danger' });
      if (!ok) return;
    }
    setSteps((list) => list.filter((_, j) => j !== i));
  }

  const roleLabel = (code: string) => roles.find((r) => String(r.value) === code)?.label ?? code;
  const userLabel = (id: string) => users.find((u) => String(u.value) === id)?.label.replace(/\s*\(.*\)$/, '') ?? '';
  const assigneeSummary = (s: EditorStep): string => {
    if (s.assignee_type === 'role') return s.assignee_role ? roleLabel(s.assignee_role) : 'Chưa chọn vai trò';
    if (s.assignee_type === 'user') return s.assignee_user_id ? userLabel(s.assignee_user_id) : 'Chưa chọn người';
    return PROCESS_ASSIGNEE_TYPE_LABELS[s.assignee_type];
  };
  const totalDays = steps.reduce((sum, s) => sum + (Number(s.duration_days) || 0), 0);
  const color = meta.color || PROCESS_CATEGORY_COLORS[meta.category];

  async function save() {
    setSaving(true);
    setErrors({});
    setFormError(null);
    const payload = {
      ...meta,
      description: meta.description || null,
      color: meta.color || null,
      steps: steps.map((s) => ({
        name: s.name,
        description: s.description || null,
        checklist: s.checklist || null,
        step_type: s.step_type,
        assignee_type: s.assignee_type,
        assignee_role: s.assignee_type === 'role' ? s.assignee_role || null : null,
        assignee_user_id: s.assignee_type === 'user' && s.assignee_user_id ? Number(s.assignee_user_id) : null,
        duration_days: s.duration_days === '' ? 0 : Number(s.duration_days),
        is_required: s.step_type === 'approval' ? true : s.is_required,
      })),
    };
    const res = await apiRequest<{ id: number }>(templateId ? `/api/processes/templates/${templateId}` : '/api/processes/templates', templateId ? 'PUT' : 'POST', payload);
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      toast(res.error, 'error');
      return;
    }
    toast(res.message ?? 'Đã lưu', 'success');
    router.push('/processes/templates');
    router.refresh();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <Card title="Thông tin chung">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="pt-name">
                Tên quy trình <span className="text-red-500">*</span>
              </label>
              <input id="pt-name" className="input" value={meta.name} onChange={(e) => setMetaField('name', e.target.value)} placeholder="VD: Tiếp nhận nhân viên mới" />
              <FieldError errors={errors} name="name" />
            </div>
            <div>
              <label className="label" htmlFor="pt-code">
                Mã quy trình <span className="text-red-500">*</span>
              </label>
              <input id="pt-code" className="input uppercase" value={meta.code} onChange={(e) => setMetaField('code', e.target.value)} placeholder="VD: QT_ONBOARD" />
              <FieldError errors={errors} name="code" />
            </div>
            <div>
              <label className="label">Nhóm</label>
              <SelectField options={CATEGORY_OPTIONS} value={meta.category} onChange={(v) => setMetaField('category', (v || 'other') as ProcessCategory)} clearable={false} />
            </div>
            <div>
              <label className="label" htmlFor="pt-color">
                Màu nhận diện
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="pt-color"
                  type="color"
                  className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                  value={color}
                  onChange={(e) => setMetaField('color', e.target.value)}
                />
                <span className="text-xs text-slate-500">{meta.color ? meta.color : 'Theo nhóm'}</span>
                {meta.color && (
                  <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => setMetaField('color', '')}>
                    Dùng màu nhóm
                  </button>
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="pt-desc">
                Mô tả
              </label>
              <textarea
                id="pt-desc"
                className="input"
                rows={2}
                value={meta.description}
                onChange={(e) => setMetaField('description', e.target.value)}
                placeholder="Mục đích, phạm vi áp dụng của quy trình"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={meta.is_active} onChange={(e) => setMetaField('is_active', e.target.checked)} />
              Đang sử dụng (cho phép khởi tạo phiếu mới)
            </label>
          </div>
        </Card>

        <Card
          title={`Các bước (${steps.length})`}
          actions={
            <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => addStep()}>
              + Thêm bước
            </button>
          }
        >
          <FieldError errors={errors} name="steps" />
          <ol className="space-y-4">
            {steps.map((s, i) => (
              <li key={s.key} className="rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: color }}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{s.name || 'Bước chưa đặt tên'}</span>
                  <IconBtn label="Lên trên" d="M12 19V5M5 12l7-7 7 7" onClick={() => move(i, -1)} disabled={i === 0} />
                  <IconBtn label="Xuống dưới" d="M12 5v14M19 12l-7 7-7-7" onClick={() => move(i, 1)} disabled={i === steps.length - 1} />
                  <IconBtn label="Chèn bước phía sau" d="M12 5v14M5 12h14" onClick={() => addStep(i + 1)} />
                  <IconBtn
                    label="Xóa bước"
                    d="M4 7h16 M10 11v6 M14 11v6 M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12 M9 7V4h6v3"
                    onClick={() => void removeStep(i)}
                    disabled={steps.length === 1}
                    danger
                  />
                </div>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label">
                      Tên bước <span className="text-red-500">*</span>
                    </label>
                    <input className="input" value={s.name} onChange={(e) => updateStep(i, { name: e.target.value })} placeholder="VD: Cấp tài khoản và thiết bị" />
                    <FieldError errors={errors} name={`steps.${i}.name`} />
                  </div>
                  <div>
                    <label className="label">Loại bước</label>
                    <SelectField options={STEP_TYPE_OPTIONS} value={s.step_type} onChange={(v) => updateStep(i, { step_type: (v || 'task') as ProcessStepType })} clearable={false} />
                    <p className="mt-1 text-xs text-slate-500">{s.step_type === 'approval' ? 'Người phụ trách duyệt hoặc từ chối; từ chối sẽ kết thúc phiếu' : 'Người phụ trách đánh dấu hoàn thành'}</p>
                  </div>
                  <div>
                    <label className="label">Thời hạn xử lý (ngày)</label>
                    <input type="number" min={0} max={365} className="input" value={s.duration_days} onChange={(e) => updateStep(i, { duration_days: e.target.value })} />
                    <FieldError errors={errors} name={`steps.${i}.duration_days`} />
                  </div>
                  <div>
                    <label className="label">Người phụ trách</label>
                    <SelectField
                      options={ASSIGNEE_OPTIONS}
                      value={s.assignee_type}
                      onChange={(v) => updateStep(i, { assignee_type: (v || 'role') as ProcessAssigneeType })}
                      clearable={false}
                    />
                    <p className="mt-1 text-xs text-slate-500">{PROCESS_ASSIGNEE_TYPE_HINTS[s.assignee_type]}</p>
                  </div>
                  <div>
                    {s.assignee_type === 'role' && (
                      <>
                        <label className="label">
                          Vai trò <span className="text-red-500">*</span>
                        </label>
                        <SelectField options={roles} value={s.assignee_role} onChange={(v) => updateStep(i, { assignee_role: v })} placeholder="Chọn vai trò" />
                        <FieldError errors={errors} name={`steps.${i}.assignee_role`} />
                      </>
                    )}
                    {s.assignee_type === 'user' && (
                      <>
                        <label className="label">
                          Người dùng <span className="text-red-500">*</span>
                        </label>
                        <SelectField options={users} value={s.assignee_user_id} onChange={(v) => updateStep(i, { assignee_user_id: v })} placeholder="Chọn người dùng" />
                        <FieldError errors={errors} name={`steps.${i}.assignee_user_id`} />
                      </>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Mô tả / hướng dẫn</label>
                    <textarea className="input" rows={2} value={s.description} onChange={(e) => updateStep(i, { description: e.target.value })} placeholder="Việc cần làm ở bước này" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Danh sách kiểm tra</label>
                    <textarea
                      className="input"
                      rows={2}
                      value={s.checklist}
                      onChange={(e) => updateStep(i, { checklist: e.target.value })}
                      placeholder={'Mỗi dòng một mục, VD:\nTạo email công ty\nCấp laptop'}
                    />
                  </div>
                  <label className={`flex items-center gap-2 text-sm sm:col-span-2 ${s.step_type === 'approval' ? 'text-slate-400' : 'text-slate-700'}`}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300"
                      checked={s.step_type === 'approval' ? true : s.is_required}
                      disabled={s.step_type === 'approval'}
                      onChange={(e) => updateStep(i, { is_required: e.target.checked })}
                    />
                    Bắt buộc (bỏ chọn để cho phép người phụ trách bỏ qua bước này)
                  </label>
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => addStep()}
            className="mt-4 w-full rounded-xl border-2 border-dashed border-slate-200 py-3 text-sm font-medium text-slate-500 transition hover:border-brand-300 hover:text-brand-700"
          >
            + Thêm bước
          </button>
        </Card>
      </div>

      <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <Card title="Xem trước luồng">
          <p className="mb-4 text-xs text-slate-500">
            {steps.length} bước · tổng thời hạn khoảng {totalDays} ngày
          </p>
          <ol>
            <li className="flex items-center gap-3 pb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-500">▶</span>
              <span className="text-sm text-slate-500">Khởi tạo phiếu</span>
            </li>
            {steps.map((s, i) => (
              <li key={s.key} className="relative flex gap-3 pb-3">
                <span className="absolute -top-3 left-[13px] h-3 w-px bg-slate-200" aria-hidden="true" />
                <span className="z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: color }}>
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2">
                  <p className="truncate text-sm font-medium text-slate-800">{s.name || 'Bước chưa đặt tên'}</p>
                  <p className="truncate text-xs text-slate-500">
                    <span className={s.step_type === 'approval' ? 'text-violet-700' : ''}>{PROCESS_STEP_TYPE_LABELS[s.step_type]}</span> · {assigneeSummary(s)} ·{' '}
                    {Number(s.duration_days) || 0} ngày{s.step_type === 'task' && !s.is_required ? ' · có thể bỏ qua' : ''}
                  </p>
                </div>
              </li>
            ))}
            <li className="relative flex items-center gap-3">
              <span className="absolute -top-3 left-[13px] h-3 w-px bg-slate-200" aria-hidden="true" />
              <span className="z-10 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-xs text-emerald-700">✓</span>
              <span className="text-sm text-slate-500">Hoàn thành</span>
            </li>
          </ol>
        </Card>
        {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        <div className="flex gap-2">
          <button type="button" className={buttonClass('primary')} onClick={() => void save()} disabled={saving}>
            {saving ? 'Đang lưu...' : templateId ? 'Lưu thay đổi' : 'Tạo quy trình'}
          </button>
          <button type="button" className={buttonClass('secondary')} onClick={() => router.push('/processes/templates')}>
            Hủy
          </button>
        </div>
      </div>
    </div>
  );
}
