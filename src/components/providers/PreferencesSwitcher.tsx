'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { applyThemeClient, LOCALES, THEME_MODES, type Locale, type ThemeMode } from '@/lib/appearance';
import { apiRequest } from '@/lib/client-api';
import type { MessageKey } from '@/i18n';
import { useUiPrefs } from './UiPrefsProvider';

const THEME_ICON: Record<ThemeMode, string> = { light: '☀', dark: '☾', system: '◐' };
const LOCALE_LABEL: Record<Locale, string> = { vi: 'Tiếng Việt', en: 'English' };

/**
 * Chon che do Sang / Toi / Theo he thong va ngon ngu.
 * Dat trong menu nguoi dung (hoac bat ky dau). Tu an phan admin da khoa.
 */
export function PreferencesSwitcher() {
  const router = useRouter();
  const { theme, locale, appearance, t } = useUiPrefs();
  const [current, setCurrent] = useState<ThemeMode>(theme);
  const [busy, setBusy] = useState(false);

  async function chooseTheme(mode: ThemeMode): Promise<void> {
    setCurrent(mode);
    applyThemeClient(mode); // ap dung ngay, khong cho server
    await apiRequest('/api/preferences', 'POST', { theme: mode });
    router.refresh();
  }

  async function chooseLocale(next: Locale): Promise<void> {
    if (next === locale) return;
    setBusy(true);
    await apiRequest('/api/preferences', 'POST', { locale: next });
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="space-y-3 px-4 py-3" data-tour="prefs-switcher">
      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-500">{t('prefs.theme')}</p>
        {appearance.allow_user_theme ? (
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={t('prefs.theme')}>
            {THEME_MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={current === m}
                onClick={() => void chooseTheme(m)}
                className={`flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium ${
                  current === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span aria-hidden="true">{THEME_ICON[m]}</span>
                {t(`prefs.theme.${m}` as MessageKey)}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">{t('prefs.locked')}</p>
        )}
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-500">{t('prefs.language')}</p>
        {appearance.allow_user_locale ? (
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={t('prefs.language')}>
            {LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={locale === l}
                disabled={busy}
                onClick={() => void chooseLocale(l)}
                className={`rounded-md px-1.5 py-1 text-xs font-medium ${
                  locale === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {LOCALE_LABEL[l]}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">{t('prefs.locked')}</p>
        )}
      </div>
    </div>
  );
}
