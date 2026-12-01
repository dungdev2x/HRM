'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import {
  applyThemeClient,
  DEFAULT_APPEARANCE,
  isThemeMode,
  readThemeClient,
  saveThemeClient,
  THEME_EVENT,
  THEME_STORAGE_KEY,
  type AppearanceSettings,
  type Locale,
  type ThemeMode,
} from '@/lib/appearance';
import { createTranslator, type MessageKey, type TranslateVars, type Translator } from '@/i18n';

interface UiPrefsValue {
  locale: Locale;
  appearance: AppearanceSettings;
  t: Translator;
}

const UiPrefsContext = createContext<UiPrefsValue | null>(null);

/** Cung cap ngon ngu, cau hinh giao dien cho Client Component; dong bo che do giao dien giua cac tab */
export function UiPrefsProvider({ locale, appearance, children }: { locale: Locale; appearance: AppearanceSettings; children: ReactNode }) {
  const value = useMemo<UiPrefsValue>(() => ({ locale, appearance, t: createTranslator(locale) }), [locale, appearance]);

  // Tab khac doi che do -> su kien 'storage' -> ap dung o tab nay
  useEffect(() => {
    function onStorage(e: StorageEvent): void {
      if (e.key !== THEME_STORAGE_KEY || !appearance.allow_user_theme) return;
      applyThemeClient(isThemeMode(e.newValue) ? e.newValue : appearance.default_theme);
      window.dispatchEvent(new Event(THEME_EVENT));
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [appearance.allow_user_theme, appearance.default_theme]);

  return <UiPrefsContext.Provider value={value}>{children}</UiPrefsContext.Provider>;
}

const FALLBACK: UiPrefsValue = { locale: 'vi', appearance: DEFAULT_APPEARANCE, t: createTranslator('vi') };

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

function subscribeTheme(cb: () => void): () => void {
  window.addEventListener(THEME_EVENT, cb);
  return () => window.removeEventListener(THEME_EVENT, cb);
}

/** Che do giao dien hien tai (luu o localStorage) + ham doi che do */
export function useThemeMode(): { mode: ThemeMode; setMode: (mode: ThemeMode) => void; canChoose: boolean } {
  const { appearance } = useUiPrefs();
  const fallback = appearance.default_theme;
  const mode = useSyncExternalStore(
    subscribeTheme,
    () => readThemeClient(fallback),
    () => fallback,
  );
  const setMode = useCallback((next: ThemeMode) => saveThemeClient(next), []);
  return { mode, setMode, canChoose: appearance.allow_user_theme };
}
