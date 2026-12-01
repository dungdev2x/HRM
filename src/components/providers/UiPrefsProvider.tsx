'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { AppearanceSettings, Locale, ThemeMode } from '@/lib/appearance';
import { createTranslator, type MessageKey, type TranslateVars, type Translator } from '@/i18n';

interface UiPrefsValue {
  locale: Locale;
  theme: ThemeMode;
  appearance: AppearanceSettings;
  t: Translator;
}

const UiPrefsContext = createContext<UiPrefsValue | null>(null);

/** Cung cap ngon ngu, che do giao dien, cau hinh giao dien cho Client Component */
export function UiPrefsProvider({
  locale,
  theme,
  appearance,
  children,
}: {
  locale: Locale;
  theme: ThemeMode;
  appearance: AppearanceSettings;
  children: ReactNode;
}) {
  const value = useMemo<UiPrefsValue>(() => ({ locale, theme, appearance, t: createTranslator(locale) }), [locale, theme, appearance]);
  return <UiPrefsContext.Provider value={value}>{children}</UiPrefsContext.Provider>;
}

const FALLBACK: UiPrefsValue = {
  locale: 'vi',
  theme: 'system',
  appearance: {
    default_theme: 'system',
    allow_user_theme: true,
    brand_color: 'blue',
    default_locale: 'vi',
    allow_user_locale: true,
    app_name: 'HRM System',
  },
  t: createTranslator('vi'),
};

export function useUiPrefs(): UiPrefsValue {
  return useContext(UiPrefsContext) ?? FALLBACK;
}

export function useT(): Translator {
  return useUiPrefs().t;
}

/** Dung trong Server Component de hien chuoi da dich ma khong can async */
export function T({ k, vars }: { k: MessageKey; vars?: TranslateVars }) {
  return <>{useT()(k, vars)}</>;
}
