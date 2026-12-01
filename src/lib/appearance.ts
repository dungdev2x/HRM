/**
 * Kieu & hang so giao dien dung chung Server / Client (khong import ma server).
 */

export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const BRAND_COLORS = [
  'indigo',
  'blue',
  'sky',
  'cyan',
  'teal',
  'emerald',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'orange',
  'amber',
] as const;
export type BrandColor = (typeof BRAND_COLORS)[number];

/** Lua chon mau chu dao: mot mau co san hoac 'custom' (quan tri tu chon trong bang mau) */
export const CUSTOM_BRAND = 'custom' as const;
export const BRAND_CHOICES = [...BRAND_COLORS, CUSTOM_BRAND] as const;
export type BrandChoice = (typeof BRAND_CHOICES)[number];

export interface BrandPreset {
  label: { vi: string; en: string };
  /** Mau chinh (vien focus, bieu tuong, lien ket) */
  base: string;
  /** Mau dam (nut chinh, hover) */
  strong: string;
}

/** Bang mau chu dao: mau 'strong' da can do tuong phan voi chu trang (>= 4.5:1) */
export const BRAND_PRESETS: Record<BrandColor, BrandPreset> = {
  indigo: { label: { vi: 'Chàm (mặc định)', en: 'Indigo (default)' }, base: '#6366f1', strong: '#4f46e5' },
  blue: { label: { vi: 'Xanh dương', en: 'Blue' }, base: '#3b82f6', strong: '#2563eb' },
  sky: { label: { vi: 'Xanh trời', en: 'Sky' }, base: '#0ea5e9', strong: '#0369a1' },
  cyan: { label: { vi: 'Lam ngọc', en: 'Cyan' }, base: '#06b6d4', strong: '#0e7490' },
  teal: { label: { vi: 'Xanh ngọc', en: 'Teal' }, base: '#14b8a6', strong: '#0f766e' },
  emerald: { label: { vi: 'Xanh lục', en: 'Emerald' }, base: '#10b981', strong: '#047857' },
  violet: { label: { vi: 'Tím', en: 'Violet' }, base: '#8b5cf6', strong: '#7c3aed' },
  purple: { label: { vi: 'Tím than', en: 'Purple' }, base: '#a855f7', strong: '#9333ea' },
  fuchsia: { label: { vi: 'Tím hồng', en: 'Fuchsia' }, base: '#d946ef', strong: '#a21caf' },
  pink: { label: { vi: 'Hồng', en: 'Pink' }, base: '#ec4899', strong: '#be185d' },
  rose: { label: { vi: 'Hồng đỏ', en: 'Rose' }, base: '#f43f5e', strong: '#e11d48' },
  orange: { label: { vi: 'Cam', en: 'Orange' }, base: '#f97316', strong: '#c2410c' },
  amber: { label: { vi: 'Hổ phách', en: 'Amber' }, base: '#f59e0b', strong: '#b45309' },
};

const HEX_RE = /^#[0-9a-f]{6}$/i;
export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && HEX_RE.test(v);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}
/** Do sang tuong doi (WCAG) */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Ti le tuong phan voi chu trang */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}
function darken(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([r * (1 - amount), g * (1 - amount), b * (1 - amount)]);
}

/**
 * Sinh cap mau tu mot mau quan tri tu chon: 'strong' toi dan den khi chu trang tren nut
 * dat tuong phan >= 4.5:1 (va dam hon mau goc it nhat 12% de hover co khac biet).
 */
export function brandFromHex(hex: string): { base: string; strong: string } {
  const base = isHexColor(hex) ? hex.toLowerCase() : BRAND_PRESETS.indigo.base;
  let amount = 0.12;
  let strong = darken(base, amount);
  while (contrastWithWhite(strong) < 4.5 && amount < 0.9) {
    amount += 0.04;
    strong = darken(base, amount);
  }
  return { base, strong };
}

/** Cap mau chu dao dang ap dung */
export function resolveBrand(settings: Pick<AppearanceSettings, 'brand_color' | 'brand_custom'>): { base: string; strong: string } {
  if (settings.brand_color === CUSTOM_BRAND) return brandFromHex(settings.brand_custom);
  const p = BRAND_PRESETS[settings.brand_color] ?? BRAND_PRESETS.indigo;
  return { base: p.base, strong: p.strong };
}

/** Cau hinh giao dien toan he thong (bang system_settings, nhom 'appearance') */
export interface AppearanceSettings {
  default_theme: ThemeMode;
  allow_user_theme: boolean;
  brand_color: BrandChoice;
  /** Mau tu chon (#rrggbb), dung khi brand_color = 'custom' */
  brand_custom: string;
  default_locale: Locale;
  allow_user_locale: boolean;
  app_name: string;
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  default_theme: 'system',
  allow_user_theme: true,
  brand_color: 'indigo',
  brand_custom: '#6366f1',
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

/**
 * Moi truong dev: go service worker / cache con sot lai tu ban production chay cung dia chi.
 * SW cu tra file JS da cache -> khong khop code moi -> Next tai lai trang lien tuc.
 */
export const DEV_SW_CLEANUP_SCRIPT = `(function(){try{if(!('serviceWorker' in navigator))return;navigator.serviceWorker.getRegistrations().then(function(rs){if(!rs.length)return;Promise.all(rs.map(function(r){return r.unregister()})).then(function(){return window.caches?caches.keys().then(function(k){return Promise.all(k.map(function(n){return caches.delete(n)}))}):null}).then(function(){if(navigator.serviceWorker.controller&&!sessionStorage.getItem('hrm_sw_cleaned')){sessionStorage.setItem('hrm_sw_cleaned','1');location.reload()}})})}catch(e){}})();`;
