'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LOCALES, type Locale } from '@/lib/appearance';
import { apiRequest } from '@/lib/client-api';
import { ThemeModeToggle } from './ThemeModeToggle';
import { useUiPrefs } from './UiPrefsProvider';

const LOCALE_LABEL: Record<Locale, string> = { vi: 'Tiếng Việt', en: 'English' };

/**
 * Chon che do Sang / Toi / Theo he thong (luu localStorage) va ngon ngu (luu cookie).
 * Dat trong menu nguoi dung (hoac bat ky dau). Tu an phan admin da khoa.
 * themeOnMobileOnly: an phan che do tren man hinh >= sm (thanh tren cung da co nut chon che do).
 */
export function PreferencesSwitcher({ themeOnMobileOnly = false }: { themeOnMobileOnly?: boolean } = {}) {
  const router = useRouter();
  const { locale, appearance, t } = useUiPrefs();
  const [busy, setBusy] = useState(false);

  async function chooseLocale(next: Locale): Promise<void> {
    if (next === locale) return;
    setBusy(true);
    await apiRequest('/api/preferences', 'POST', { locale: next });
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="space-y-3 px-4 py-3" data-tour="prefs-switcher">
      <div className={themeOnMobileOnly ? 'sm:hidden' : undefined}>
        <p className="mb-1.5 text-xs font-medium text-slate-500">{t('prefs.theme')}</p>
        {appearance.allow_user_theme ? (
          <ThemeModeToggle labels />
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
