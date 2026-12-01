'use client';

import type { ReactNode } from 'react';
import { THEME_MODES, type ThemeMode } from '@/lib/appearance';
import type { MessageKey } from '@/i18n';
import { useT, useThemeMode } from './UiPrefsProvider';

const ICON_PATH: Record<ThemeMode, ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  dark: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  system: (
    <>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
};

export function ThemeIcon({ mode, className = 'h-4 w-4' }: { mode: ThemeMode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ICON_PATH[mode]}
    </svg>
  );
}

/**
 * Nut chon che do Sang / Toi / Theo he thong. Lua chon luu o localStorage cua trinh duyet.
 * - `labels`: hien chu canh bieu tuong (menu nguoi dung)
 * - mac dinh: chi bieu tuong, gon (trang dang nhap, thanh tren cung)
 */
export function ThemeModeToggle({ labels = false, className = '' }: { labels?: boolean; className?: string }) {
  const t = useT();
  const { mode, setMode, canChoose } = useThemeMode();
  if (!canChoose) return null;

  return (
    <div
      role="radiogroup"
      aria-label={t('prefs.theme')}
      className={`inline-grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5 ring-1 ring-slate-200/70 ${labels ? 'w-full' : ''} ${className}`}
    >
      {THEME_MODES.map((m) => {
        const label = t(`prefs.theme.${m}` as MessageKey);
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setMode(m)}
            className={`flex items-center justify-center gap-1.5 rounded-md text-xs font-medium transition ${
              labels ? 'px-1.5 py-1.5' : 'h-7 w-8'
            } ${active ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
          >
            <ThemeIcon mode={m} className="h-3.5 w-3.5" />
            {labels && label}
          </button>
        );
      })}
    </div>
  );
}
