import type { Locale } from '@/lib/appearance';
import { en, NAV_EN } from './en';
import { vi, type Dictionary, type MessageKey } from './vi';

/** Dung chung server / client */
export const DICTIONARIES: Record<Locale, Dictionary> = { vi, en };

export type TranslateVars = Record<string, string | number>;
export type Translator = (key: MessageKey, vars?: TranslateVars) => string;

export function createTranslator(locale: Locale): Translator {
  const dict = DICTIONARIES[locale] ?? vi;
  return (key, vars) => {
    let text: string = dict[key] ?? vi[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  };
}

/** Dich nhan menu (giu nguyen neu chua co ban dich) */
export function translateNavLabel(label: string, locale: Locale): string {
  return locale === 'en' ? (NAV_EN[label] ?? label) : label;
}

export type { MessageKey, Dictionary };
