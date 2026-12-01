import type { NextRequest } from 'next/server';
import { handleError, ok, parseBody } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { setPending2faCookie, setSessionCookie } from '@/lib/session-cookie';
import { authenticate, markLoggedIn } from '@/services/auth.service';
import type { SessionUser } from '@/types';
import { loginSchema } from '@/validations/auth';

/** Ket qua dang nhap: requires_2fa = true -> client chuyen sang buoc nhap ma */
export interface LoginResponse {
  requires_2fa: boolean;
  user: SessionUser | null;
}

export async function POST(req: NextRequest) {
  try {
    const input = await parseBody(req, loginSchema);
    const result = await authenticate(input, req);
    if (result.twoFactorEnabled) {
      const res = ok<LoginResponse>({ requires_2fa: true, user: null }, 'Vui lòng nhập mã xác thực 2 bước');
      await setPending2faCookie(res, result.user.id);
      return res;
    }
    await markLoggedIn(result.user.id);
    await writeAudit({ user: result.user, action: 'login', entity: 'user', entityId: result.user.id, req });
    const res = ok<LoginResponse>({ requires_2fa: false, user: result.user }, 'Đăng nhập thành công');
    await setSessionCookie(res, result.user, result.sessionVersion);
    return res;
  } catch (err) {
    return handleError(err);
  }
}
