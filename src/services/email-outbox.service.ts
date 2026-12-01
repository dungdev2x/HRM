import 'server-only';
import { execute, paginate, query, queryOne, WhereBuilder } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import type { EmailOutboxRow } from '@/lib/mailer';
import type { Paginated } from '@/types';

export interface EmailFilter {
  status?: string;
  category?: string;
  search?: string;
}

/** Danh sach email (khong tai noi dung HTML de nhe) */
export type EmailListItem = Omit<EmailOutboxRow, 'html' | 'text_body'>;

export async function listEmails(filter: EmailFilter, page: number, pageSize: number): Promise<Paginated<EmailListItem>> {
  const w = new WhereBuilder();
  w.add('status = ?', filter.status);
  w.add('category = ?', filter.category);
  w.like(['to_email', 'to_name', 'subject'], filter.search);
  return paginate<EmailListItem>(
    `SELECT id, to_email, to_name, subject, category, status, attempts, last_error, attachment_name, attachment_path,
            scheduled_at, sent_at, created_at
     FROM email_outbox ${w.sql()} ORDER BY id DESC`,
    `SELECT COUNT(*) FROM email_outbox ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getEmail(id: number): Promise<EmailOutboxRow> {
  const row = await queryOne<EmailOutboxRow>('SELECT * FROM email_outbox WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Email');
  return row;
}

/** Dua email ve hang doi de gui lai */
export async function resendEmail(id: number): Promise<void> {
  await getEmail(id);
  await execute("UPDATE email_outbox SET status = 'pending', attempts = 0, last_error = NULL, scheduled_at = NOW() WHERE id = ?", [id]);
}

/** Cac nhom email da xuat hien (cho bo loc) */
export async function emailCategories(): Promise<string[]> {
  return (await query<{ c: string }>('SELECT DISTINCT category AS c FROM email_outbox ORDER BY c')).map((r) => r.c);
}
