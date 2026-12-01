/**
 * Kieu & hang so giao dien dung chung Server / Client (khong import ma server).
 */

export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const BRAND_COLORS = ['blue', 'indigo', 'emerald', 'violet', 'rose', 'orange'] as const;
export type BrandColor = (typeof BRAND_COLORS)[number];

export interface BrandPreset {
  label: { vi: string; en: string };
  /** Mau chinh (nut, lien ket) */
  base: string;
  /** Mau dam (nut chinh, hover) */
  strong: string;
}

export const BRAND_PRESETS: Record<BrandColor, BrandPreset> = {
  blue: { label: { vi: 'Xanh dương', en: 'Blue' }, base: '#2f6fed', strong: '#1f5ad6' },
  indigo: { label: { vi: 'Chàm', en: 'Indigo' }, base: '#5b5bd6', strong: '#4444c4' },
  emerald: { label: { vi: 'Xanh lục', en: 'Emerald' }, base: '#0f9f6e', strong: '#0b7f58' },
  violet: { label: { vi: 'Tím', en: 'Violet' }, base: '#8b5cf6', strong: '#7040e0' },
  rose: { label: { vi: 'Hồng đỏ', en: 'Rose' }, base: '#e1406b', strong: '#c42a55' },
  orange: { label: { vi: 'Cam', en: 'Orange' }, base: '#ea6a1f', strong: '#c75512' },
};

/** Cau hinh giao dien toan he thong (bang system_settings, nhom 'appearance') */
export interface AppearanceSettings {
  default_theme: ThemeMode;
  allow_user_theme: boolean;
  brand_color: BrandColor;
  default_locale: Locale;
  allow_user_locale: boolean;
  app_name: string;
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  default_theme: 'system',
  allow_user_theme: true,
  brand_color: 'blue',
  default_locale: 'vi',
  allow_user_locale: true,
  app_name: 'HRM System',
};

/** Cookie luu lua chon rieng cua nguoi dung tren trinh duyet */
export const THEME_COOKIE = 'hrm_theme';
export const LOCALE_COOKIE = 'hrm_locale';

export function isThemeMode(v: unknown): v is ThemeMode {
  return typeof v === 'string' && (THEME_MODES as readonly string[]).includes(v);
}
export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** Che do / ngon ngu thuc te ap dung cho nguoi dung */
export function resolvePreferences(
  settings: AppearanceSettings,
  cookieTheme: string | undefined,
  cookieLocale: string | undefined,
): { theme: ThemeMode; locale: Locale } {
  return {
    theme: settings.allow_user_theme && isThemeMode(cookieTheme) ? cookieTheme : settings.default_theme,
    locale: settings.allow_user_locale && isLocale(cookieLocale) ? cookieLocale : settings.default_locale,
  };
}

/** Ap dung che do giao dien ngay tren trinh duyet (client) */
export function applyThemeClient(mode: ThemeMode): void {
  const root = document.documentElement;
  const dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  root.dataset.themeMode = mode;
}

/** Script chay truoc khi trang hien (tranh nhay mau) cho che do 'system' */
export const SYSTEM_THEME_SCRIPT = `(function(){try{var r=document.documentElement;if(r.dataset.themeMode!=='system')return;var m=window.matchMedia('(prefers-color-scheme: dark)');var a=function(){if(r.dataset.themeMode==='system')r.classList.toggle('dark',m.matches)};a();m.addEventListener('change',a)}catch(e){}})();`;
