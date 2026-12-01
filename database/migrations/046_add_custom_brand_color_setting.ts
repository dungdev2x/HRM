import type { Migration } from '../types';

/**
 * Mau chu dao tu chon: them cau hinh appearance.brand_custom (#RRGGBB),
 * dung khi appearance.brand_color = 'custom'. Cap nhat mo ta danh sach mau co san.
 */
const BRAND_LIST = 'indigo | blue | sky | cyan | teal | emerald | violet | purple | fuchsia | pink | rose | orange | amber | custom';

const migration: Migration = {
  description: 'Mau chu dao tu chon (appearance.brand_custom) va mo rong bang mau co san',
  up: [
    `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, group_name, label, description)
     VALUES ('appearance.brand_custom', '#6366f1', 'string', 'appearance', 'Màu chủ đạo tự chọn', 'Mã màu #RRGGBB, dùng khi Màu chủ đạo = custom')`,
    `UPDATE system_settings SET description = '${BRAND_LIST}' WHERE setting_key = 'appearance.brand_color'`,
  ],
  down: [
    // Dang dung mau tu chon -> tra ve mac dinh truoc khi xoa cau hinh
    "UPDATE system_settings SET setting_value = 'indigo' WHERE setting_key = 'appearance.brand_color' AND setting_value = 'custom'",
    "DELETE FROM system_settings WHERE setting_key = 'appearance.brand_custom'",
    "UPDATE system_settings SET description = 'indigo | blue | teal | emerald | violet | rose | orange' WHERE setting_key = 'appearance.brand_color'",
  ],
};

export default migration;
