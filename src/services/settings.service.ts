import 'server-only';
import { DEFAULT_SETTINGS, DEFAULT_TAX_BRACKETS } from '@/config/default-settings';
import { execute, getPool, query, type Queryable } from '@/lib/db';
import { AppError } from '@/lib/errors';
import type { SystemSetting } from '@/types';
import type { PayrollConfig, SettingDefinition, TaxBracket } from '@/types/payroll';
import type { SettingsUpdateInput } from '@/validations/payroll';

const DEFAULT_MAP = new Map<string, SettingDefinition>(DEFAULT_SETTINGS.map((s) => [s.key, s]));

/** Tat ca cau hinh: gia tri trong DB, bo sung gia tri mac dinh neu DB thieu */
export async function listSettings(group?: string): Promise<SystemSetting[]> {
  const rows = await query<SystemSetting>(
    `SELECT * FROM system_settings ${group ? 'WHERE group_name = ?' : ''} ORDER BY group_name, setting_key`,
    group ? [group] : [],
  );
  const map = new Map<string, SystemSetting>(rows.map((r) => [r.setting_key, r]));
  for (const def of DEFAULT_SETTINGS) {
    if (group && def.group_name !== group) continue;
    if (!map.has(def.key)) {
      map.set(def.key, {
        setting_key: def.key,
        setting_value: def.value,
        value_type: def.value_type,
        group_name: def.group_name,
        label: def.label,
        description: def.description,
        created_at: '',
        updated_at: '',
      });
    }
  }
  const order = new Map<string, number>(DEFAULT_SETTINGS.map((s, i) => [s.key, i]));
  return Array.from(map.values()).sort((a, b) => (order.get(a.setting_key) ?? 999) - (order.get(b.setting_key) ?? 999));
}

/** Gom cau hinh theo nhom */
export async function getSettingsGrouped(): Promise<Record<string, SystemSetting[]>> {
  const all = await listSettings();
  const grouped: Record<string, SystemSetting[]> = {};
  for (const s of all) (grouped[s.group_name] ??= []).push(s);
  return grouped;
}

/** Lay gia tri chuoi cua 1 key */
export async function getSetting(key: string, conn: Queryable = getPool()): Promise<string | null> {
  const rows = await query<{ setting_value: string }>('SELECT setting_value FROM system_settings WHERE setting_key = ?', [key], conn);
  return rows[0]?.setting_value ?? DEFAULT_MAP.get(key)?.value ?? null;
}

/** Lay map key -> value cho mot nhom */
export async function getSettings(group: string, conn: Queryable = getPool()): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const def of DEFAULT_SETTINGS) if (def.group_name === group) result[def.key] = def.value;
  const rows = await query<{ setting_key: string; setting_value: string }>(
    'SELECT setting_key, setting_value FROM system_settings WHERE group_name = ?',
    [group],
    conn,
  );
  for (const r of rows) result[r.setting_key] = r.setting_value;
  return result;
}

export async function getNumberSetting(key: string, fallback = 0, conn: Queryable = getPool()): Promise<number> {
  const v = Number(await getSetting(key, conn));
  return Number.isFinite(v) ? v : fallback;
}

/** Cac thu lam viec trong tuan (1..7) */
export async function getWorkWeekdays(conn: Queryable = getPool()): Promise<number[]> {
  const raw = (await getSetting('attendance.work_weekdays', conn)) ?? '1,2,3,4,5';
  const days = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
  return days.length ? days : [1, 2, 3, 4, 5];
}

function validateValue(def: Pick<SettingDefinition, 'value_type' | 'label'>, value: string): string {
  if (def.value_type === 'number') {
    if (value.trim() === '' || !Number.isFinite(Number(value))) throw new AppError(`${def.label} phải là số`, 422);
    return String(Number(value));
  }
  if (def.value_type === 'boolean') return value === 'true' || value === '1' ? '1' : '0';
  if (def.value_type === 'json') {
    try {
      JSON.parse(value);
    } catch {
      throw new AppError(`${def.label} không phải JSON hợp lệ`, 422);
    }
  }
  return value;
}

function parseTaxBrackets(raw: string): TaxBracket[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('invalid');
  return parsed.map((b: unknown) => {
    const obj = b as { up_to?: unknown; rate?: unknown };
    const rate = Number(obj.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) throw new Error('invalid');
    return { up_to: obj.up_to === null || obj.up_to === undefined ? null : Number(obj.up_to), rate };
  });
}

/** Cap nhat nhieu cau hinh 1 luc (upsert) */
export async function updateSettings(input: SettingsUpdateInput): Promise<string[]> {
  const existing = new Map<string, SystemSetting>((await listSettings()).map((s) => [s.setting_key, s]));
  const changed: string[] = [];
  for (const [key, raw] of Object.entries(input)) {
    const def = existing.get(key);
    if (!def) throw new AppError(`Khóa cấu hình không tồn tại: ${key}`, 422);
    const value = validateValue(def, raw === null ? '' : String(raw));
    if (key === 'payroll.tax_brackets') {
      try {
        parseTaxBrackets(value);
      } catch {
        throw new AppError('Biểu thuế không hợp lệ: cần mảng [{"up_to": số|null, "rate": 0..1}]', 422);
      }
    }
    await execute(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, label, description)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value, def.value_type, def.group_name, def.label, def.description],
    );
    changed.push(key);
  }
  return changed;
}

/** Doc cau hinh tinh luong */
export async function getPayrollConfig(conn: Queryable = getPool()): Promise<PayrollConfig> {
  const s = await getSettings('payroll', conn);
  const num = (key: string): number => {
    const v = Number(s[`payroll.${key}`]);
    return Number.isFinite(v) ? v : Number(DEFAULT_MAP.get(`payroll.${key}`)?.value ?? 0);
  };
  let brackets: TaxBracket[] = DEFAULT_TAX_BRACKETS;
  try {
    brackets = parseTaxBrackets(s['payroll.tax_brackets'] ?? '');
  } catch {
    brackets = DEFAULT_TAX_BRACKETS;
  }
  return {
    personal_deduction: num('personal_deduction'),
    dependent_deduction: num('dependent_deduction'),
    base_salary_reference: num('base_salary_reference'),
    insurance_cap_multiplier: num('insurance_cap_multiplier'),
    regional_min_wage: num('regional_min_wage'),
    employee_si_rate: num('employee_si_rate'),
    employee_hi_rate: num('employee_hi_rate'),
    employee_ui_rate: num('employee_ui_rate'),
    employer_si_rate: num('employer_si_rate'),
    employer_hi_rate: num('employer_hi_rate'),
    employer_ui_rate: num('employer_ui_rate'),
    union_fee_rate: num('union_fee_rate'),
    union_fee_cap_multiplier: num('union_fee_cap_multiplier'),
    employer_union_fee_rate: num('employer_union_fee_rate'),
    tax_brackets: brackets,
    flat_tax_rate: num('flat_tax_rate'),
    flat_tax_threshold: num('flat_tax_threshold'),
    standard_hours_per_day: num('standard_hours_per_day') || 8,
  };
}
