'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { normalizeSearchText } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { MODULES } from '@/lib/permissions';
import { ALL_PERMISSION_KEYS, PermissionGrid } from '../PermissionGrid';

/** Vai tro co san dung lam mau */
export interface RoleTemplate {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permissions: string[];
}

/** "Trưởng nhóm kinh doanh" -> "truong_nhom_kinh_doanh" */
function toRoleCode(name: string): string {
  const slug = normalizeSearchText(name)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
  return /^[a-z]/.test(slug) ? slug : slug ? `role_${slug}` : '';
}

/** So chuc nang (module) co it nhat 1 quyen */
function moduleCount(perms: Set<string> | string[]): number {
  const list = Array.isArray(perms) ? perms : [...perms];
  return new Set(list.map((p) => p.split(':')[0])).size;
}

const EMPTY_TEMPLATE = 0;

export function RoleCreateForm({ templates }: { templates: RoleTemplate[] }) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [templateId, setTemplateId] = useState<number>(EMPTY_TEMPLATE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [customized, setCustomized] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function onNameChange(v: string): void {
    setName(v);
    if (!codeTouched) setCode(toRoleCode(v));
  }

  async function chooseTemplate(id: number): Promise<void> {
    if (
      customized &&
      !(await confirm({
        title: 'Áp dụng mẫu phân quyền',
        description: 'Các quyền bạn đã chỉnh thủ công sẽ được thay thế bằng bộ quyền của mẫu đã chọn.',
        confirmLabel: 'Áp dụng mẫu',
        tone: 'warning',
      }))
    )
      return;
    setTemplateId(id);
    const tpl = templates.find((t) => t.id === id);
    setSelected(new Set(tpl ? tpl.permissions : []));
    setCustomized(false);
  }

  function onGridChange(next: Set<string>): void {
    setSelected(next);
    setCustomized(true);
  }

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    const res = await apiRequest<{ id: number }>('/api/roles', 'POST', {
      code,
      name,
      description: description || null,
      permissions: [...selected],
    });
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    router.push(`/roles/${res.data.id}`);
    router.refresh();
  }

  const totalModules = MODULES.length;
  const fieldError = (key: string) =>
    errors[key]?.map((m) => (
      <p key={m} className="mt-1 text-xs text-red-600">
        {m}
      </p>
    ));

  return (
    <form onSubmit={onSubmit} className="space-y-6 pb-20">
      {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}

      {/* Buoc 1: thong tin */}
      <section className="card">
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <StepBadge n={1} />
          <div>
            <h2 className="text-base font-semibold text-slate-800">Thông tin vai trò</h2>
            <p className="text-xs text-slate-500">Tên hiển thị khi gán cho người dùng</p>
          </div>
        </header>
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="role-name">
              Tên vai trò <span className="text-red-500">*</span>
            </label>
            <input
              id="role-name"
              className="input"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="vd: Trưởng nhóm kinh doanh"
              required
              autoFocus
            />
            {fieldError('name')}
          </div>
          <div>
            <label className="label" htmlFor="role-code">
              Mã vai trò <span className="text-red-500">*</span>
            </label>
            <input
              id="role-code"
              className="input font-mono"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setCodeTouched(true);
              }}
              placeholder="truong_nhom_kinh_doanh"
              required
            />
            <p className="mt-1 text-xs text-slate-500">Tự tạo từ tên; chữ thường không dấu, số, dấu gạch dưới. Không đổi được sau khi tạo.</p>
            {fieldError('code')}
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="role-desc">
              Mô tả
            </label>
            <textarea
              id="role-desc"
              className="input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Vai trò này dùng cho ai, được làm gì..."
            />
            {fieldError('description')}
          </div>
        </div>
      </section>

      {/* Buoc 2: mau quyen */}
      <section className="card">
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <StepBadge n={2} />
          <div>
            <h2 className="text-base font-semibold text-slate-800">Bắt đầu từ mẫu</h2>
            <p className="text-xs text-slate-500">Sao chép quyền của một vai trò có sẵn, sau đó tinh chỉnh ở bước 3</p>
          </div>
        </header>
        <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
          <TemplateCard
            active={templateId === EMPTY_TEMPLATE}
            title="Bắt đầu trống"
            description="Không có quyền nào, tự chọn từng quyền"
            meta="0 quyền"
            onClick={() => void chooseTemplate(EMPTY_TEMPLATE)}
          />
          {templates.map((t) => (
            <TemplateCard
              key={t.id}
              active={templateId === t.id}
              title={t.name}
              description={t.description ?? ''}
              meta={`${t.permissions.length} quyền · ${moduleCount(t.permissions)}/${totalModules} chức năng`}
              badge={t.is_system ? 'Hệ thống' : 'Tùy chỉnh'}
              onClick={() => void chooseTemplate(t.id)}
            />
          ))}
        </div>
      </section>

      {/* Buoc 3: ma tran quyen */}
      <section className="card">
        <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3">
          <StepBadge n={3} />
          <div className="mr-auto">
            <h2 className="text-base font-semibold text-slate-800">Tùy chỉnh quyền</h2>
            <p className="text-xs text-slate-500">Bấm tiêu đề cột để chọn cả cột. Chọn quyền bất kỳ sẽ tự bật quyền “Truy cập” của chức năng đó.</p>
          </div>
          <div className="flex gap-3 text-xs">
            <button type="button" className="text-brand-700 hover:underline" onClick={() => onGridChange(new Set(ALL_PERMISSION_KEYS))}>
              Chọn tất cả
            </button>
            <button type="button" className="text-slate-500 hover:underline" onClick={() => onGridChange(new Set())}>
              Bỏ chọn tất cả
            </button>
          </div>
        </header>
        <PermissionGrid selected={selected} onChange={onGridChange} disabled={saving} />
      </section>

      {/* Thanh hanh dong co dinh */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-6 py-3">
          <span className="mr-auto text-sm text-slate-600">
            <strong className="text-slate-900">{selected.size}</strong>/{ALL_PERMISSION_KEYS.length} quyền ·{' '}
            <strong className="text-slate-900">{moduleCount(selected)}</strong>/{totalModules} chức năng
            {customized && templateId !== EMPTY_TEMPLATE && <span className="ml-2 text-xs text-amber-600">(đã chỉnh so với mẫu)</span>}
          </span>
          <Link href="/roles" className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
            Hủy
          </Link>
          <button
            type="submit"
            disabled={saving || !name.trim() || !code.trim()}
            className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? 'Đang tạo...' : 'Tạo vai trò'}
          </button>
        </div>
      </div>
    </form>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
      {n}
    </span>
  );
}

function TemplateCard({
  active,
  title,
  description,
  meta,
  badge,
  onClick,
}: {
  active: boolean;
  title: string;
  description: string;
  meta: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex flex-col items-start rounded-lg border p-4 text-left transition ${
        active ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-100' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <span className="flex w-full items-center gap-2">
        <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${active ? 'border-brand-600 bg-brand-600 ring-2 ring-white ring-inset' : 'border-slate-300'}`} />
        <span className="font-medium text-slate-800">{title}</span>
        {badge && <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 uppercase">{badge}</span>}
      </span>
      {description && <span className="mt-1.5 line-clamp-2 text-xs text-slate-500">{description}</span>}
      <span className="mt-2 text-xs font-medium text-slate-600">{meta}</span>
    </button>
  );
}
