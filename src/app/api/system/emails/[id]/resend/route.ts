import { ok, parseId, withAuth } from '@/lib/api';
import { sendPendingEmails } from '@/lib/mailer';
import { resendEmail } from '@/services/email-outbox.service';

/** POST /api/system/emails/:id/resend - dua lai vao hang doi va gui ngay */
export const POST = withAuth<{ id: string }>(
  async ({ params }) => {
    await resendEmail(parseId(params.id));
    await sendPendingEmails(20);
    return ok(null, 'Đã gửi lại email');
  },
  { module: 'system', action: 'manage' },
);
