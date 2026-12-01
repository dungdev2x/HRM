import { defaultPermissionsFor, PHASE3_MODULES } from '../../src/lib/permissions';
import type { Migration } from '../types';

const SYSTEM_ROLES = ['admin', 'hr', 'accountant', 'manager', 'employee'];

function permissionInserts(): string[] {
  const out: string[] = [];
  for (const role of SYSTEM_ROLES) {
    const keys = defaultPermissionsFor(role).filter((k) => (PHASE3_MODULES as readonly string[]).includes(k.split(':')[0]));
    if (keys.length === 0) continue;
    const values = keys.map((k) => {
      const [m, a] = k.split(':');
      return `((SELECT id FROM roles WHERE code = '${role}'), '${m}', '${a}')`;
    });
    out.push(`INSERT IGNORE INTO role_permissions (role_id, module, action) VALUES ${values.join(',\n')}`);
  }
  return out;
}

/** Cau hinh giao dien do quan tri vien dat tai /system/appearance */
const APPEARANCE: [string, string, string, string, string][] = [
  ['appearance.default_theme', 'system', 'string', 'Chế độ giao diện mặc định', 'light | dark | system (theo cài đặt của thiết bị)'],
  ['appearance.allow_user_theme', 'true', 'boolean', 'Cho phép người dùng tự chọn chế độ giao diện', null as unknown as string],
  ['appearance.brand_color', 'indigo', 'string', 'Màu chủ đạo', 'indigo | blue | teal | emerald | violet | rose | orange'],
  ['appearance.default_locale', 'vi', 'string', 'Ngôn ngữ mặc định', 'vi | en'],
  ['appearance.allow_user_locale', 'true', 'boolean', 'Cho phép người dùng tự chọn ngôn ngữ', null as unknown as string],
  ['appearance.app_name', 'HRM System', 'string', 'Tên ứng dụng hiển thị', null as unknown as string],
];

const esc = (s: string | null): string => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);

const migration: Migration = {
  description: 'Quyen mac dinh cho module dot 3 (social, points) va cau hinh giao dien (appearance.*)',
  up: [
    ...permissionInserts(),
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description) VALUES ${APPEARANCE.map(
      ([k, v, t, l, d]) => `(${esc(k)}, ${esc(v)}, ${esc(t)}, 'appearance', ${esc(l)}, ${esc(d)})`,
    ).join(', ')}`,
  ],
  down: [
    `DELETE FROM role_permissions WHERE module IN (${PHASE3_MODULES.map((m) => `'${m}'`).join(',')})`,
    "DELETE FROM system_settings WHERE group_name = 'appearance'",
  ],
};

export default migration;
