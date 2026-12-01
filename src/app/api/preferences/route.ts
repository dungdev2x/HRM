import { z } from 'zod';
import { AppError } from '@/lib/errors';
import { ok, parseBody, withAuth } from '@/lib/api';
import { LOCALE_COOKIE, LOCALES, THEME_COOKIE, THEME_MODES } from '@/lib/appearance';
import { getAppearance } from '@/services/appearance.service';

const schema = z.object({
  theme: z.enum(THEME_MODES).optional(),
  locale: z.enum(LOCALES).optional(),
});

const ONE_YEAR = 60 * 60 * 24 * 365;

/** POST /api/preferences { theme?, locale? } -> luu lua chon rieng cua nguoi dung (cookie) */
export const POST = withAuth(async ({ req }) => {
  const input = await parseBody(req, schema);
  const settings = await getAppearance();
  if (input.theme && !settings.allow_user_theme) throw new AppError('Quản trị viên không cho phép tự chọn chế độ giao diện', 403);
  if (input.locale && !settings.allow_user_locale) throw new AppError('Quản trị viên không cho phép tự chọn ngôn ngữ', 403);
  const res = ok(input, 'Đã lưu tùy chọn');
  const opts = { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' as const };
  if (input.theme) res.cookies.set(THEME_COOKIE, input.theme, opts);
  if (input.locale) res.cookies.set(LOCALE_COOKIE, input.locale, opts);
  return res;
});
