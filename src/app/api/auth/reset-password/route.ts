import type { NextRequest } from 'next/server';
import { handleError, ok, parseBody } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { resetPasswordWithToken } from '@/services/security.service';
import { resetPasswordSchema } from '@/validations/auth';

/** POST /api/auth/reset-password { token, new_password, confirm_password } */
export async function POST(req: NextRequest) {
  try {
    const input = await parseBody(req, resetPasswordSchema);
    const userId = await resetPasswordWithToken(input.token, input.new_password);
    await writeAudit({ user: null, action: 'reset_password', entity: 'user', entityId: userId, description: 'Đặt lại mật khẩu qua email', req });
    return ok(null, 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.');
  } catch (err) {
    return handleError(err);
  }
}
