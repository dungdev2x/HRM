'use client';

import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { useT } from '@/components/providers/UiPrefsProvider';
import type { MessageKey } from '@/i18n';
import {
  BRAND_COLORS,
  BRAND_PRESETS,
  LOCALES,
  THEME_MODES,
  type AppearanceSettings,
  type BrandColor,
  type ThemeMode,
  reapplyThemeClient,
} from '@/lib/appearance';
import { apiRequest } from '@/lib/client-api';

const LOCALE_LABEL = { vi: 'Tiếng Việt', en: 'English' } as const;

/** Bien mau chu dao cho khung xem truoc (phai khai bao lai vi --color-brand-* tinh tai :root) */
function brandVars(color: BrandColor, dark: boolean): CSSProperties {
  const { base, strong } = BRAND_PRESETS[color];
  const surface = dark ? '#0c0e14' : '#ffffff';
  return {
    '--brand-base': base,
    '--brand-strong': strong,
    '--color-brand-500': base,
    '--color-brand-600': strong,
    '--color-brand-50': `color-mix(in srgb, ${base} ${dark ? 16 : 8}%, ${surface})`,
    '--color-brand-100': `color-mix(in srgb, ${base} ${dark ? 28 : 17}%, ${surface})`,
    '--color-brand-700': dark ? `color-mix(in srgb, ${base} 62%, #ffffff)` : `color-mix(in srgb, ${strong} 82%, #000000)`,
  } as CSSProperties;
}

/** Hinh minh hoa nho cho the chon che do */
function ThemeThumb({ mode }: { mode: ThemeMode }) {
  const light = (
    <div className="flex h-full w-full gap-1 bg-[#eef0f5] p-1.5">
      <div className="w-1/4 rounded-sm bg-[#ffffff]" />
      <div className="flex-1 space-y-1">
        <div className="h-2 rounded-sm bg-[#ffffff]" />
        <div className="h-6 rounded-sm bg-[#ffffff]" />
      </div>
    </div>
  );
  const dark = (
    <div className="flex h-full w-full gap-1 bg-[#0c0e14] p-1.5">
      <div className="w-1/4 rounded-sm bg-[#1a1e28]" />
      <div className="flex-1 space-y-1">
        <div className="h-2 rounded-sm bg-[#1a1e28]" />
        <div className="h-6 rounded-sm bg-[#1a1e28]" />
      </div>
    </div>
  );
  if (mode === 'light') return light;
  if (mode === 'dark') return dark;
  return (
    <div className="relative h-full w-full">
      {light}
      <div className="absolute inset-0" style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}>
        {dark}
      </div>
    </div>
  );
}

export function AppearanceForm({ initial, canManage }: { initial: AppearanceSettings; canManage: boolean }) {
  const router = useRouter();
  const t = useT();
  const [form, setForm] = useState<AppearanceSettings>(initial);
  const [previewDark, setPreviewDark] = useState(initial.default_theme === 'dark');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof AppearanceSettings>(k: K, v: AppearanceSettings[K]): void => {
    setForm((f) => ({ ...f, [k]: v }));
    setMsg(null);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  async function save(): Promise<void> {
    setSaving(true);
    const res = await apiRequest('/api/system/appearance', 'PUT', form);
    setSaving(false);
    setMsg(res.success ? { ok: true, text: t('appearance.saved') } : { ok: false, text: res.error });
    if (res.success) {
      reapplyThemeClient(form); // nguoi chua tu chon che do -> theo mac dinh moi ngay
      router.refresh();
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <div className="space-y-6 xl:col-span-3">
        <section className="card p-5" data-tour="appearance-theme">
          <h2 className="text-base font-semibold text-slate-800">{t('appearance.theme_section')}</h2>
          <p className="mt-1 text-xs text-slate-500">{t('appearance.default_theme_help')}</p>
          <div className="mt-4 grid grid-cols-3 gap-3" role="radiogroup" aria-label={t('appearance.default_theme')}>
            {THEME_MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={form.default_theme === m}
                disabled={!canManage}
                onClick={() => {
                  set('default_theme', m);
                  setPreviewDark(m === 'dark' || (m === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches));
                }}
                className={`overflow-hidden rounded-lg border-2 text-left transition ${
                  form.default_theme === m ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="h-16">
                  <ThemeThumb mode={m} />
                </div>
                <p className="border-t border-slate-200 px-3 py-2 text-sm font-medium text-slate-800">{t(`prefs.theme.${m}` as MessageKey)}</p>
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-600"
              checked={form.allow_user_theme}
              disabled={!canManage}
              onChange={(e) => set('allow_user_theme', e.target.checked)}
            />
            {t('appearance.allow_user_theme')}
          </label>
        </section>

        <section className="card p-5" data-tour="appearance-brand">
          <h2 className="text-base font-semibold text-slate-800">{t('appearance.brand_section')}</h2>
          <div className="mt-4 flex flex-wrap gap-3" role="radiogroup" aria-label={t('appearance.brand_section')}>
            {BRAND_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={form.brand_color === c}
                disabled={!canManage}
                onClick={() => set('brand_color', c)}
                className={`flex items-center gap-2 rounded-full border-2 py-1 pr-3 pl-1 text-sm ${
                  form.brand_color === c ? 'border-slate-800' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="h-6 w-6 rounded-full" style={{ background: BRAND_PRESETS[c].base }} aria-hidden="true" />
                <span className="text-slate-700">{BRAND_PRESETS[c].label.vi}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="card p-5" data-tour="appearance-locale">
          <h2 className="text-base font-semibold text-slate-800">{t('appearance.locale_section')}</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <label className="label" htmlFor="ap-locale">
                {t('appearance.default_locale')}
              </label>
              <select
                id="ap-locale"
                className="input"
                value={form.default_locale}
                disabled={!canManage}
                onChange={(e) => set('default_locale', e.target.value as AppearanceSettings['default_locale'])}
              >
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {LOCALE_LABEL[l]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ap-name">
                {t('appearance.app_name')}
              </label>
              <input
                id="ap-name"
                className="input"
                value={form.app_name}
                maxLength={60}
                disabled={!canManage}
                onChange={(e) => set('app_name', e.target.value)}
              />
            </div>
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-600"
              checked={form.allow_user_locale}
              disabled={!canManage}
              onChange={(e) => set('allow_user_locale', e.target.checked)}
            />
            {t('appearance.allow_user_locale')}
          </label>
          <p className="mt-3 text-xs text-slate-500">{t('appearance.locale_note')}</p>
        </section>

        {canManage && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!dirty || saving}
              className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? t('common.saving') : t('common.save')}
            </button>
            {msg && <span className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</span>}
          </div>
        )}
      </div>

      {/* Xem truoc truc tiep */}
      <div className="xl:col-span-2">
        <div className="sticky top-20 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">{t('appearance.preview')}</p>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
              {[false, true].map((d) => (
                <button
                  key={String(d)}
                  type="button"
                  onClick={() => setPreviewDark(d)}
                  className={`rounded-md px-2 py-1 ${previewDark === d ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  {d ? t('prefs.theme.dark') : t('prefs.theme.light')}
                </button>
              ))}
            </div>
          </div>
          <div className={previewDark ? 'dark' : ''}>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm" style={brandVars(form.brand_color, previewDark)}>
              <div className="flex h-10 items-center gap-2 border-b border-slate-200 bg-white px-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-600 text-[10px] font-bold text-white">HR</span>
                <span className="text-sm font-semibold text-slate-800">{form.app_name || 'HRM'}</span>
              </div>
              <div className="flex">
                <div className="w-32 space-y-1 border-r border-slate-200 bg-white p-2 text-xs">
                  <div className="rounded-md bg-brand-50 px-2 py-1 font-medium text-brand-700">Bảng điều khiển</div>
                  <div className="px-2 py-1 text-slate-600">Nhân viên</div>
                  <div className="px-2 py-1 text-slate-600">Chấm công</div>
                  <div className="px-2 py-1 text-slate-600">Lương</div>
                </div>
                <div className="flex-1 space-y-3 p-3">
                  <div className="card p-3">
                    <p className="text-xs text-slate-500">Nhân sự đang làm việc</p>
                    <p className="text-xl font-semibold text-slate-900">128</p>
                    <div className="mt-2 flex gap-1">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200">Đã duyệt</span>
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200">Chờ duyệt</span>
                    </div>
                  </div>
                  <div className="card flex items-end gap-1.5 p-3" aria-hidden="true">
                    {[40, 65, 50, 80, 60].map((h, i) => (
                      <div key={i} className="flex-1 rounded-t" style={{ height: h * 0.6, background: 'var(--series-1)' }} />
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <span className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white">Nút chính</span>
                    <span className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">Nút phụ</span>
                    <span className="px-1 py-1.5 text-xs text-brand-700 underline">Liên kết</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
