import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { enableTwoFactor } from '@/services/security.service';
import { twoFactorCodeSchema } from '@/validations/auth';

/** POST /api/auth/2fa/enable { code } -> { recovery_codes } (chi hien 1 lan) */
export const POST = withAuth(async ({ req, user }) => {
  const { code } = await parseBody(req, twoFactorCodeSchema);
  const recovery = await enableTwoFactor(user.id, code);
  await writeAudit({ user, action: 'enable_2fa', entity: 'user', entityId: user.id, req });
  return ok({ recovery_codes: recovery }, 'Đã bật xác thực 2 bước');
});
