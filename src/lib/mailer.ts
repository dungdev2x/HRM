import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { execute, getPool, insertRow, query, type Queryable } from './db';

/**
 * GUI EMAIL qua hang doi (bang email_outbox).
 * - queueEmail(): them vao hang doi (an toan trong transaction).
 * - sendPendingEmails(): gui cac email dang cho (goi boi tac vu dinh ky hoac ngay sau khi queue).
 * - Neu chua cau hinh SMTP (.env SMTP_HOST) -> email duoc danh dau 'skipped' nhung van luu noi dung,
 *   quan tri vien xem tai trang Email he thong (tien cho moi truong dev).
 *
 * Bien moi truong: SMTP_HOST, SMTP_PORT, SMTP_SECURE (true/false), SMTP_USER, SMTP_PASS,
 *                  MAIL_FROM (vd "HRM <no-reply@congty.vn>"), APP_URL (vd https://hrm.congty.vn)
 */

export interface EmailInput {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text?: string;
  category?: string;
  attachmentName?: string;
  attachmentPath?: string;
}

export interface EmailOutboxRow {
  id: number;
  to_email: string;
  to_name: string | null;
  subject: string;
  html: string;
  text_body: string | null;
  category: string;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  last_error: string | null;
  attachment_name: string | null;
  attachment_path: string | null;
  scheduled_at: string;
  sent_at: string | null;
  created_at: string;
}

export interface SendResult {
  sent: number;
  failed: number;
  skipped: number;
}

const MAX_ATTEMPTS = 5;

declare global {
  // eslint-disable-next-line no-var
  var __hrmMailer: Transporter | null | undefined;
}

export function isSmtpConfigured(): boolean {
  return !!process.env.SMTP_HOST;
}

function getTransport(): Transporter | null {
  if (globalThis.__hrmMailer !== undefined) return globalThis.__hrmMailer;
  globalThis.__hrmMailer = isSmtpConfigured()
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' } : undefined,
      })
    : null;
  return globalThis.__hrmMailer;
}

/** Duong dan tuyet doi toi ung dung (dung trong link email) */
export function appUrl(path = '/'): string {
  const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Khung email thong nhat.
 * @param bodyHtml noi dung HTML (da escape phan du lieu nguoi dung)
 * @param action nut hanh dong (tuy chon)
 */
export function renderEmail(title: string, bodyHtml: string, action?: { label: string; url: string }): string {
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#1f5ad6;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
    : '';
  return `<!doctype html><html lang="vi"><body style="margin:0;background:#f5f7fb;font-family:Segoe UI,Arial,sans-serif;color:#1e293b">
<div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">
<div style="background:#1f5ad6;color:#fff;padding:14px 24px;font-weight:700">HRM System</div>
<div style="padding:24px"><h2 style="margin:0 0 12px;font-size:18px">${escapeHtml(title)}</h2>${bodyHtml}${button}</div>
<div style="padding:12px 24px;background:#f8fafc;color:#64748b;font-size:12px">Email gửi tự động từ hệ thống quản lý nhân sự. Vui lòng không trả lời email này.</div>
</div></body></html>`;
}

/** Them email vao hang doi; tra ve id */
export async function queueEmail(input: EmailInput, conn: Queryable = getPool()): Promise<number> {
  return insertRow(
    'email_outbox',
    {
      to_email: input.to,
      to_name: input.toName ?? null,
      subject: input.subject.slice(0, 255),
      html: input.html,
      text_body: input.text ?? null,
      category: input.category ?? 'general',
      attachment_name: input.attachmentName ?? null,
      attachment_path: input.attachmentPath ?? null,
    },
    conn,
  );
}

/** Gui cac email dang cho trong hang doi */
export async function sendPendingEmails(limit = 50): Promise<SendResult> {
  const rows = await query<EmailOutboxRow>(
    `SELECT * FROM email_outbox WHERE status IN ('pending','failed') AND attempts < ? AND scheduled_at <= NOW()
     ORDER BY id LIMIT ?`,
    [MAX_ATTEMPTS, limit],
  );
  const result: SendResult = { sent: 0, failed: 0, skipped: 0 };
  const transport = getTransport();
  for (const row of rows) {
    if (!transport) {
      await execute(
        "UPDATE email_outbox SET status = 'skipped', last_error = 'Chưa cấu hình SMTP (SMTP_HOST trong .env)', attempts = attempts + 1 WHERE id = ?",
        [row.id],
      );
      result.skipped++;
      continue;
    }
    try {
      await transport.sendMail({
        from: process.env.MAIL_FROM ?? 'HRM System <no-reply@hrm.local>',
        to: row.to_name ? `"${row.to_name.replace(/"/g, '')}" <${row.to_email}>` : row.to_email,
        subject: row.subject,
        html: row.html,
        text: row.text_body ?? undefined,
        attachments: row.attachment_path ? [{ filename: row.attachment_name ?? 'tep-dinh-kem', path: row.attachment_path }] : undefined,
      });
      await execute("UPDATE email_outbox SET status = 'sent', sent_at = NOW(), attempts = attempts + 1, last_error = NULL WHERE id = ?", [row.id]);
      result.sent++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await execute("UPDATE email_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?", [msg.slice(0, 1000), row.id]);
      result.failed++;
    }
  }
  return result;
}

/** Queue roi gui ngay (khong cho tac vu dinh ky) - dung cho email quan trong nhu dat lai mat khau */
export async function sendEmailNow(input: EmailInput): Promise<void> {
  await queueEmail(input);
  await sendPendingEmails(10).catch((err: unknown) => console.error('[MAIL] Gui ngay that bai', err));
}

export { escapeHtml };
