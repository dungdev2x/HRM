import { z } from 'zod';
import { ok, parseBody, withAuth } from '@/lib/api';
import { BRAND_CHOICES, DEFAULT_APPEARANCE, LOCALES, THEME_MODES } from '@/lib/appearance';
import { writeAudit } from '@/lib/audit';
import { getAppearance, updateAppearance } from '@/services/appearance.service';

const appearanceSchema = z.object({
  default_theme: z.enum(THEME_MODES, { error: 'Chế độ không hợp lệ' }),
  allow_user_theme: z.coerce.boolean(),
  brand_color: z.enum(BRAND_CHOICES, { error: 'Màu không hợp lệ' }),
  brand_custom: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Mã màu phải có dạng #RRGGBB')
    .optional()
    .transform((v) => v ?? DEFAULT_APPEARANCE.brand_custom),
  default_locale: z.enum(LOCALES, { error: 'Ngôn ngữ không hợp lệ' }),
  allow_user_locale: z.coerce.boolean(),
  app_name: z.string().trim().min(1, 'Vui lòng nhập tên ứng dụng').max(60, 'Tối đa 60 ký tự'),
});

export const GET = withAuth(async () => ok(await getAppearance()), { module: 'system' });

export const PUT = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, appearanceSchema);
    await updateAppearance(input);
    await writeAudit({ user, action: 'update', entity: 'appearance', changes: input, req });
    return ok(input, 'Đã lưu cấu hình giao diện');
  },
  { module: 'system', action: 'manage' },
);
