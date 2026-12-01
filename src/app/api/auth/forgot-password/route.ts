import type { NextRequest } from 'next/server';
import { getClientIp, handleError, ok, parseBody } from '@/lib/api';
import { requestPasswordReset } from '@/services/security.service';
import { forgotPasswordSchema } from '@/validations/auth';

/** POST /api/auth/forgot-password { email } - luon tra ve cung mot thong diep (khong lo email co ton tai) */
export async function POST(req: NextRequest) {
  try {
    const { email } = await parseBody(req, forgotPasswordSchema);
    await requestPasswordReset(email, getClientIp(req));
    return ok(null, 'Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu trong vài phút.');
  } catch (err) {
    return handleError(err);
  }
}
