'use client';

import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { useT } from '@/components/providers/UiPrefsProvider';
import type { MessageKey } from '@/i18n';
import {
  BRAND_COLORS,
  BRAND_PRESETS,
  CUSTOM_BRAND,
  contrastWithWhite,
  isHexColor,
  resolveBrand,
  LOCALES,
  THEME_MODES,
  type AppearanceSettings,
  type ThemeMode,
  reapplyThemeClient,
} from '@/lib/appearance';
import { apiRequest } from '@/lib/client-api';

const LOCALE_LABEL = { vi: 'Tiếng Việt', en: 'English' } as const;

/** Bien mau chu dao cho khung xem truoc (phai khai bao lai vi --color-brand-* tinh tai :root) */
function brandVars({ base, strong }: { base: string; strong: string }, dark: boolean): CSSProperties {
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
  const brand = resolveBrand(form);
  const [hexDraft, setHexDraft] = useState(initial.brand_custom);
  const isCustom = form.brand_color === CUSTOM_BRAND;

  function setCustom(hex: string): void {
    setHexDraft(hex);
    if (isHexColor(hex)) {
      setForm((f) => ({ ...f, brand_color: CUSTOM_BRAND, brand_custom: hex.toLowerCase() }));
      setMsg(null);
    }
  }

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
          <p className="mt-1 text-xs text-slate-500">Chọn một màu có sẵn hoặc tự chọn trong bảng màu. Màu nút được tự làm đậm để chữ trắng luôn dễ đọc.</p>
          <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7" role="radiogroup" aria-label={t('appearance.brand_section')}>
            {BRAND_COLORS.map((c) => {
              const active = form.brand_color === c;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!canManage}
                  onClick={() => set('brand_color', c)}
                  title={BRAND_PRESETS[c].label.vi}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-xs transition ${
                    active ? 'border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-500' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm"
                    style={{ background: `linear-gradient(135deg, ${BRAND_PRESETS[c].base}, ${BRAND_PRESETS[c].strong})` }}
                    aria-hidden="true"
                  >
                    {active && '✓'}
                  </span>
                  <span className="truncate">{BRAND_PRESETS[c].label.vi.replace(' (mặc định)', '')}</span>
                </button>
              );
            })}
            {/* Tu chon trong bang mau */}
            <label
              role="radio"
              aria-checked={isCustom}
              title="Tự chọn màu"
              className={`relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-xs transition ${
                isCustom ? 'border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-500' : 'border-dashed border-slate-300 text-slate-600 hover:border-slate-400'
              } ${canManage ? '' : 'pointer-events-none opacity-60'}`}
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm"
                style={{
                  background: isCustom
                    ? form.brand_custom
                    : 'conic-gradient(#ef4444, #f59e0b, #22c55e, #06b6d4, #6366f1, #d946ef, #ef4444)',
                }}
                aria-hidden="true"
              >
                {isCustom ? '✓' : '+'}
              </span>
              <span className="truncate">Tự chọn</span>
              <input
                type="color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={form.brand_custom}
                disabled={!canManage}
                onChange={(e) => setCustom(e.target.value)}
                onClick={() => {
                  if (!isCustom) setCustom(form.brand_custom);
                }}
                aria-label="Chọn màu trong bảng màu"
              />
            </label>
          </div>

          {isCustom && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <input
                type="color"
                className="h-10 w-14 cursor-pointer rounded-md border border-slate-300 bg-white p-1"
                value={form.brand_custom}
                disabled={!canManage}
                onChange={(e) => setCustom(e.target.value)}
                aria-label="Bảng màu"
              />
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor="ap-hex">
                  Mã màu
                </label>
                <input
                  id="ap-hex"
                  className={`input h-9 w-32 font-mono uppercase ${isHexColor(hexDraft) ? '' : 'border-red-400'}`}
                  value={hexDraft}
                  maxLength={7}
                  disabled={!canManage}
                  onChange={(e) => setCustom(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)}
                  placeholder="#6366F1"
                />
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="h-9 w-9 rounded-md" style={{ background: brand.base }} title={`Màu chính ${brand.base}`} />
                <span className="h-9 w-9 rounded-md" style={{ background: brand.strong }} title={`Màu nút ${brand.strong}`} />
                <span>
                  Màu nút <span className="font-mono">{brand.strong.toUpperCase()}</span>
                  <br />
                  Tương phản chữ trắng {contrastWithWhite(brand.strong).toFixed(1)}:1
                </span>
              </div>
            </div>
          )}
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
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm" style={brandVars(brand, previewDark)}>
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
