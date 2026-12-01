import { ok, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { clearSessionCookie } from '@/lib/session-cookie';
import { revokeAllSessions } from '@/services/security.service';

/** POST /api/auth/logout-all - dang xuat khoi moi thiet bi (ke ca thiet bi hien tai) */
export const POST = withAuth(async ({ req, user }) => {
  await revokeAllSessions(user.id);
  await writeAudit({ user, action: 'logout_all', entity: 'user', entityId: user.id, req });
  const res = ok(null, 'Đã đăng xuất khỏi mọi thiết bị');
  clearSessionCookie(res);
  return res;
});
