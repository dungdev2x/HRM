import { ok, withAuth } from '@/lib/api';
import { startTwoFactorSetup } from '@/services/security.service';

/** POST /api/auth/2fa/setup -> { secret, otpauth_url, qr_data_url } (chua bat cho toi khi xac nhan ma) */
export const POST = withAuth(async ({ user }) => ok(await startTwoFactorSetup(user.id)));
