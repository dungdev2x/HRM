import { z } from 'zod';
import { AppError } from '@/lib/errors';
import { ok, parseBody, withAuth } from '@/lib/api';
import { LOCALE_COOKIE, LOCALES } from '@/lib/appearance';
import { getAppearance } from '@/services/appearance.service';

const schema = z.object({ locale: z.enum(LOCALES) });

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * POST /api/preferences { locale } -> luu ngon ngu cua nguoi dung (cookie, server can de render).
 * Che do giao dien (sang / toi / he thong) luu o localStorage phia trinh duyet, khong qua API.
 */
export const POST = withAuth(async ({ req }) => {
  const input = await parseBody(req, schema);
  const settings = await getAppearance();
  if (!settings.allow_user_locale) throw new AppError('Quản trị viên không cho phép tự chọn ngôn ngữ', 403);
  const res = ok(input, 'Đã lưu tùy chọn');
  res.cookies.set(LOCALE_COOKIE, input.locale, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  res.cookies.delete('hrm_theme'); // cookie che do cu (truoc khi chuyen sang localStorage)
  return res;
});
