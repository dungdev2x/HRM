import 'server-only';
import { randomBytes } from 'node:crypto';
import { execute, insertRow, paginate, query, queryOne, WhereBuilder } from '@/lib/db';
import { NotFoundError } from '@/lib/errors';
import { notifyUser } from '@/lib/notify';
import { SUPER_ADMIN_ROLE } from '@/lib/permissions';
import type { Paginated } from '@/types';
import type { AnonymousFeedbackWithNames, FeedbackLookup } from '@/types/engagement';
import type { FeedbackInput, FeedbackReplyInput } from '@/validations/engagement';

/**
 * Hop thu gop y AN DANH.
 * KHONG luu nguoi gui, ma nhan vien, IP hay user agent. Khong ghi audit log o buoc gui
 * (audit log co user_id). Nguoi gui chi giu ma tra cuu de xem phan hoi.
 */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bo ky tu de nham (0/O, 1/I)

function generateTrackingCode(): string {
  const bytes = randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

/** Chuan hoa ma nguoi dung nhap: bo khoang trang / gach, viet hoa */
export function normalizeTrackingCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase();
}

/** Dinh dang hien thi: XXXX-XXXX-XXXX */
export function formatTrackingCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}

export async function submitFeedback(input: FeedbackInput): Promise<string> {
  let code = generateTrackingCode();
  for (let i = 0; i < 5; i++) {
    const exists = await queryOne<{ id: number }>('SELECT id FROM anonymous_feedback WHERE tracking_code = ?', [code]);
    if (!exists) break;
    code = generateTrackingCode();
  }
  await insertRow('anonymous_feedback', { ...input, tracking_code: code });
  // Bao cho nguoi phu trach (co quyen quan ly gan ket) - noi dung KHONG kem thong tin nguoi gui
  const handlers = await query<{ id: number }>(
    `SELECT DISTINCT u.id FROM users u
     LEFT JOIN roles r ON r.code = u.role
     LEFT JOIN role_permissions rp ON rp.role_id = r.id AND rp.module = 'engagement' AND rp.action = 'manage'
     WHERE u.is_active = 1 AND (u.role = ? OR rp.role_id IS NOT NULL)`,
    [SUPER_ADMIN_ROLE],
  );
  for (const h of handlers) {
    await notifyUser(h.id, { title: 'Có góp ý ẩn danh mới', link: '/engagement/feedback', type: 'info' });
  }
  return code;
}

export async function lookupFeedback(code: string): Promise<FeedbackLookup | null> {
  return queryOne<FeedbackLookup>(
    'SELECT category, content, status, hr_reply, replied_at, created_at FROM anonymous_feedback WHERE tracking_code = ?',
    [normalizeTrackingCode(code)],
  );
}

export interface FeedbackFilter {
  status?: string;
  category?: string;
  search?: string;
}

export async function listFeedback(filter: FeedbackFilter, page: number, pageSize: number): Promise<Paginated<AnonymousFeedbackWithNames>> {
  const w = new WhereBuilder();
  w.add('f.status = ?', filter.status);
  w.add('f.category = ?', filter.category);
  w.like(['f.content', 'f.hr_reply'], filter.search);
  return paginate<AnonymousFeedbackWithNames>(
    `SELECT f.*, d.name AS department_name FROM anonymous_feedback f LEFT JOIN departments d ON d.id = f.department_id
     ${w.sql()} ORDER BY FIELD(f.status,'new','in_review','resolved'), f.created_at DESC`,
    `SELECT COUNT(*) FROM anonymous_feedback f ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function replyFeedback(id: number, input: FeedbackReplyInput): Promise<void> {
  const row = await queryOne<{ id: number; hr_reply: string | null }>('SELECT id, hr_reply FROM anonymous_feedback WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Góp ý');
  const replyChanged = (input.hr_reply ?? null) !== (row.hr_reply ?? null);
  await execute(
    `UPDATE anonymous_feedback SET status = ?, hr_reply = ?, replied_at = ${replyChanged ? 'IF(? IS NULL, NULL, NOW())' : 'replied_at'} WHERE id = ?`,
    replyChanged ? [input.status, input.hr_reply, input.hr_reply, id] : [input.status, input.hr_reply, id],
  );
}
