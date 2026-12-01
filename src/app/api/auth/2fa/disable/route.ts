import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { disableTwoFactor } from '@/services/security.service';
import { disableTwoFactorSchema } from '@/validations/auth';

/** POST /api/auth/2fa/disable { password, code } */
export const POST = withAuth(async ({ req, user }) => {
  const input = await parseBody(req, disableTwoFactorSchema);
  await disableTwoFactor(user.id, input.password, input.code);
  await writeAudit({ user, action: 'disable_2fa', entity: 'user', entityId: user.id, req });
  return ok(null, 'Đã tắt xác thực 2 bước');
});
