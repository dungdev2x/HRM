import { ok, withAuth } from '@/lib/api';
import { isSmtpConfigured, sendPendingEmails } from '@/lib/mailer';

/** POST /api/system/emails/send-pending - gui ngay cac email dang cho */
export const POST = withAuth(
  async () => {
    const r = await sendPendingEmails(200);
    const note = isSmtpConfigured() ? '' : ' (chưa cấu hình SMTP nên email được đánh dấu "Chưa gửi")';
    return ok(r, `Đã gửi ${r.sent}, lỗi ${r.failed}, bỏ qua ${r.skipped}${note}`);
  },
  { module: 'system', action: 'manage' },
);
