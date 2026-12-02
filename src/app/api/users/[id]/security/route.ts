import { z } from 'zod';
import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError, ForbiddenError } from '@/lib/errors';
import { SUPER_ADMIN_ROLE } from '@/lib/permissions';
import { clearFailedAttempts, resetTwoFactor, revokeAllSessions } from '@/services/security.service';
import { getUser } from '@/services/user.service';

const actionSchema = z.object({
  action: z.enum(['logout_all', 'unlock', 'reset_2fa'], { error: 'Thao tác không hợp lệ' }),
});

const MESSAGES: Record<z.infer<typeof actionSchema>['action'], string> = {
  logout_all: 'Đã đăng xuất người dùng khỏi mọi thiết bị',
  unlock: 'Đã mở khóa đăng nhập',
  reset_2fa: 'Đã tắt xác thực 2 bước, người dùng có thể thiết lập lại',
};

/** POST /api/users/:id/security { action } - thao tac bao mat cua quan tri vien */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const { action } = await parseBody(req, actionSchema);
    const target = await getUser(id);
    if (target.role === SUPER_ADMIN_ROLE && user.role !== SUPER_ADMIN_ROLE) {
      throw new ForbiddenError('Chỉ Quản trị hệ thống mới thao tác được với tài khoản quản trị');
    }
    if (action === 'reset_2fa' && id === user.id) throw new AppError('Tắt xác thực 2 bước của bạn tại trang Hồ sơ', 422);
    if (action === 'logout_all') await revokeAllSessions(id);
    if (action === 'unlock') await clearFailedAttempts(id);
    if (action === 'reset_2fa') await resetTwoFactor(id);
    await writeAudit({ user, action: `admin_${action}`, entity: 'user', entityId: id, req });
    return ok(null, MESSAGES[action]);
  },
  { module: 'users', action: 'manage' },
);
