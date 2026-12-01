/**
 * Kieu & hang so giao dien dung chung Server / Client (khong import ma server).
 */

export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const BRAND_COLORS = ['indigo', 'blue', 'teal', 'emerald', 'violet', 'rose', 'orange'] as const;
export type BrandColor = (typeof BRAND_COLORS)[number];

export interface BrandPreset {
  label: { vi: string; en: string };
  /** Mau chinh (vien focus, bieu tuong, lien ket) */
  base: string;
  /** Mau dam (nut chinh, hover) */
  strong: string;
}

/** Bang mau chu dao: da can do tuong phan chu trang tren nen 'strong' (>= 4.5:1) */
export const BRAND_PRESETS: Record<BrandColor, BrandPreset> = {
  indigo: { label: { vi: 'Chàm (mặc định)', en: 'Indigo (default)' }, base: '#6366f1', strong: '#4f46e5' },
  blue: { label: { vi: 'Xanh dương', en: 'Blue' }, base: '#3b82f6', strong: '#2563eb' },
  teal: { label: { vi: 'Xanh ngọc', en: 'Teal' }, base: '#14b8a6', strong: '#0f766e' },
  emerald: { label: { vi: 'Xanh lục', en: 'Emerald' }, base: '#10b981', strong: '#047857' },
  violet: { label: { vi: 'Tím', en: 'Violet' }, base: '#8b5cf6', strong: '#7c3aed' },
  rose: { label: { vi: 'Hồng đỏ', en: 'Rose' }, base: '#f43f5e', strong: '#e11d48' },
  orange: { label: { vi: 'Cam', en: 'Orange' }, base: '#f97316', strong: '#c2410c' },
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
  brand_color: 'indigo',
  default_locale: 'vi',
  allow_user_locale: true,
  app_name: 'HRM System',
};

/** Khoa localStorage luu che do giao dien nguoi dung chon tren trinh duyet */
export const THEME_STORAGE_KEY = 'hrm_theme';
/** Cookie luu ngon ngu (server can biet de render dung ngon ngu) */
export const LOCALE_COOKIE = 'hrm_locale';
/** Su kien noi bo bao che do giao dien vua doi (cung tab) */
export const THEME_EVENT = 'hrm-theme-change';

export function isThemeMode(v: unknown): v is ThemeMode {
  return typeof v === 'string' && (THEME_MODES as readonly string[]).includes(v);
}
export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** Ngon ngu thuc te ap dung cho nguoi dung */
export function resolveLocale(settings: AppearanceSettings, cookieLocale: string | undefined): Locale {
  return settings.allow_user_locale && isLocale(cookieLocale) ? cookieLocale : settings.default_locale;
}

/** Ap dung che do giao dien ngay tren trinh duyet (client) */
export function applyThemeClient(mode: ThemeMode): void {
  const root = document.documentElement;
  const dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  root.dataset.themeMode = mode;
  root.style.colorScheme = dark ? 'dark' : 'light';
}

/** Doc che do dang ap dung (do THEME_SCRIPT dat tren <html>) */
export function readThemeClient(fallback: ThemeMode): ThemeMode {
  const v = document.documentElement.dataset.themeMode;
  return isThemeMode(v) ? v : fallback;
}

/** Luu lua chon vao localStorage, ap dung ngay va bao cho cac component dang nghe */
export function saveThemeClient(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    /* che do an danh / bi chan storage: van ap dung cho phien hien tai */
  }
  applyThemeClient(mode);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Ap dung lai sau khi quan tri doi cau hinh: dung lua chon da luu (neu duoc phep), khong thi mac dinh moi */
export function reapplyThemeClient(settings: Pick<AppearanceSettings, 'default_theme' | 'allow_user_theme'>): void {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    /* bo qua */
  }
  applyThemeClient(settings.allow_user_theme && isThemeMode(stored) ? stored : settings.default_theme);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/**
 * Script chay trong <head> truoc khi trang hien (tranh nhay mau):
 * doc localStorage (neu quan tri cho phep tu chon), neu khong dung mac dinh he thong
 * (data-default-theme tren <html>); theo doi thay doi cua he dieu hanh khi o che do 'system'.
 */
export const THEME_SCRIPT = `(function(){try{var r=document.documentElement,d=r.getAttribute('data-default-theme')||'system',m=d;if(r.getAttribute('data-allow-user-theme')==='1'){var s=localStorage.getItem('${'hrm_theme'}');if(s==='light'||s==='dark'||s==='system')m=s}var q=window.matchMedia('(prefers-color-scheme: dark)');var a=function(){var k=r.dataset.themeMode,x=k==='dark'||(k==='system'&&q.matches);r.classList.toggle('dark',x);r.style.colorScheme=x?'dark':'light'};r.dataset.themeMode=m;a();q.addEventListener('change',function(){if(r.dataset.themeMode==='system')a()})}catch(e){}})();`;
