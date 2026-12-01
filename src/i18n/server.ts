import 'server-only';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, resolvePreferences, THEME_COOKIE, type Locale, type ThemeMode } from '@/lib/appearance';
import { getAppearance } from '@/services/appearance.service';
import { createTranslator, type Translator } from './index';

export interface UiPreferences {
  theme: ThemeMode;
  locale: Locale;
}

/** Che do giao dien + ngon ngu thuc te cua request hien tai */
export async function getUiPreferences(): Promise<UiPreferences> {
  const [store, settings] = await Promise.all([cookies(), getAppearance()]);
  return resolvePreferences(settings, store.get(THEME_COOKIE)?.value, store.get(LOCALE_COOKIE)?.value);
}

export async function getLocale(): Promise<Locale> {
  return (await getUiPreferences()).locale;
}

/** Ham dich cho Server Component */
export async function getT(): Promise<Translator> {
  return createTranslator(await getLocale());
}
