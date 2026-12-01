import 'server-only';
import { execute, query } from '@/lib/db';
import {
  BRAND_CHOICES,
  DEFAULT_APPEARANCE,
  isHexColor,
  isLocale,
  isThemeMode,
  type AppearanceSettings,
  type BrandChoice,
} from '@/lib/appearance';

/**
 * Cau hinh giao dien toan he thong (system_settings, nhom 'appearance').
 * Doc rat thuong xuyen (moi request qua root layout) nen co bo nho dem ngan.
 */

const CACHE_MS = 30_000;

declare global {
  // eslint-disable-next-line no-var
  var __hrmAppearance: { value: AppearanceSettings; at: number } | undefined;
}

function parse(rows: { setting_key: string; setting_value: string }[]): AppearanceSettings {
  const get = (k: string): string | undefined => rows.find((r) => r.setting_key === `appearance.${k}`)?.setting_value;
  const theme = get('default_theme');
  const locale = get('default_locale');
  const brand = get('brand_color');
  const custom = get('brand_custom');
  return {
    default_theme: isThemeMode(theme) ? theme : DEFAULT_APPEARANCE.default_theme,
    allow_user_theme: (get('allow_user_theme') ?? 'true') === 'true',
    brand_color: (BRAND_CHOICES as readonly string[]).includes(brand ?? '') ? (brand as BrandChoice) : DEFAULT_APPEARANCE.brand_color,
    brand_custom: isHexColor(custom) ? custom.toLowerCase() : DEFAULT_APPEARANCE.brand_custom,
    default_locale: isLocale(locale) ? locale : DEFAULT_APPEARANCE.default_locale,
    allow_user_locale: (get('allow_user_locale') ?? 'true') === 'true',
    app_name: get('app_name')?.trim() || DEFAULT_APPEARANCE.app_name,
  };
}

export async function getAppearance(): Promise<AppearanceSettings> {
  const cached = globalThis.__hrmAppearance;
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  try {
    const rows = await query<{ setting_key: string; setting_value: string }>(
      "SELECT setting_key, setting_value FROM system_settings WHERE group_name = 'appearance'",
    );
    const value = parse(rows);
    globalThis.__hrmAppearance = { value, at: Date.now() };
    return value;
  } catch {
    // CSDL chua san sang (vd chua migrate) -> dung mac dinh, khong lam hong trang
    return DEFAULT_APPEARANCE;
  }
}

export async function updateAppearance(input: AppearanceSettings): Promise<void> {
  const entries: [string, string][] = [
    ['default_theme', input.default_theme],
    ['allow_user_theme', String(input.allow_user_theme)],
    ['brand_color', input.brand_color],
    ['brand_custom', input.brand_custom.toLowerCase()],
    ['default_locale', input.default_locale],
    ['allow_user_locale', String(input.allow_user_locale)],
    ['app_name', input.app_name],
  ];
  for (const [k, v] of entries) {
    await execute(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, label)
       VALUES (?, ?, 'string', 'appearance', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [`appearance.${k}`, v, k],
    );
  }
  globalThis.__hrmAppearance = undefined;
}
