import { ok, parseBody, withAuth } from '@/lib/api';
import { getUserSecurityInfo, setEmailNotifications } from '@/services/security.service';
import { notificationSettingsSchema } from '@/validations/auth';

export const GET = withAuth(async ({ user }) => ok({ email_enabled: (await getUserSecurityInfo(user.id)).email_notifications }));

/** PUT /api/auth/notification-settings { email_enabled } */
export const PUT = withAuth(async ({ req, user }) => {
  const { email_enabled } = await parseBody(req, notificationSettingsSchema);
  await setEmailNotifications(user.id, email_enabled);
  return ok({ email_enabled }, email_enabled ? 'Đã bật nhận thông báo qua email' : 'Đã tắt nhận thông báo qua email');
});
