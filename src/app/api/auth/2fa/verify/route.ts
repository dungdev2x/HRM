import type { NextRequest } from 'next/server';
import { handleError, ok, parseBody } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { UnauthorizedError } from '@/lib/errors';
import { PENDING_2FA_COOKIE, verifyPending2fa } from '@/lib/session';
import { clearPending2faCookie, setSessionCookie } from '@/lib/session-cookie';
import { loadSessionUser, markLoggedIn } from '@/services/auth.service';
import { lockedMinutesLeft, recordFailedAttempt, verifySecondFactor } from '@/services/security.service';
import { twoFactorCodeSchema } from '@/validations/auth';

/** POST /api/auth/2fa/verify { code } - buoc 2 cua dang nhap (cong khai, dung cookie tam) */
export async function POST(req: NextRequest) {
  try {
    const userId = await verifyPending2fa(req.cookies.get(PENDING_2FA_COOKIE)?.value);
    if (!userId) throw new UnauthorizedError('Phiên xác thực đã hết hạn, vui lòng đăng nhập lại');
    const mins = await lockedMinutesLeft(userId);
    if (mins > 0) throw new UnauthorizedError(`Tài khoản đang tạm khóa. Vui lòng thử lại sau ${mins} phút.`);
    const { code } = await parseBody(req, twoFactorCodeSchema);
    if (!(await verifySecondFactor(userId, code))) {
      const result = await recordFailedAttempt(userId);
      await writeAudit({
        user: null,
        action: result.locked ? 'account_locked' : 'login_failed',
        entity: 'user',
        entityId: userId,
        description: 'Sai mã xác thực 2 bước',
        req,
      });
      if (result.locked) {
        const res = handleError(new UnauthorizedError(`Nhập sai quá nhiều lần. Tài khoản bị tạm khóa ${result.lockoutMinutes} phút.`));
        clearPending2faCookie(res);
        return res;
      }
      throw new UnauthorizedError('Mã xác thực không đúng');
    }
    const session = await loadSessionUser(userId);
    await markLoggedIn(userId);
    await writeAudit({ user: session.user, action: 'login', entity: 'user', entityId: userId, description: 'Đăng nhập (2FA)', req });
    const res = ok(session.user, 'Đăng nhập thành công');
    await setSessionCookie(res, session.user, session.sessionVersion);
    return res;
  } catch (err) {
    return handleError(err);
  }
}
