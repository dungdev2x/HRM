import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { setSessionCookie } from '@/lib/session-cookie';
import { changePassword } from '@/services/auth.service';
import { changePasswordSchema } from '@/validations/auth';

/** Doi mat khau: cac thiet bi khac bi dang xuat, thiet bi hien tai duoc cap lai phien */
export const POST = withAuth(async ({ req, user }) => {
  const input = await parseBody(req, changePasswordSchema);
  const sessionVersion = await changePassword(user.id, input);
  await writeAudit({ user, action: 'change_password', entity: 'user', entityId: user.id, req });
  const res = ok(null, 'Đổi mật khẩu thành công. Các thiết bị khác đã được đăng xuất.');
  await setSessionCookie(res, user, sessionVersion);
  return res;
});
