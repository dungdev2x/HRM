import 'server-only';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, resolveLocale, type Locale } from '@/lib/appearance';
import { getAppearance } from '@/services/appearance.service';
import { createTranslator, type Translator } from './index';

/** Ngon ngu thuc te cua request hien tai (che do giao dien do trinh duyet tu quyet qua localStorage) */
export async function getLocale(): Promise<Locale> {
  const [store, settings] = await Promise.all([cookies(), getAppearance()]);
  return resolveLocale(settings, store.get(LOCALE_COOKIE)?.value);
}

/** Ham dich cho Server Component */
export async function getT(): Promise<Translator> {
  return createTranslator(await getLocale());
}
