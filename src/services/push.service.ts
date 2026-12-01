import 'server-only';
import * as webpush from 'web-push';
import type { PushSubscription as WebPushSubscription } from 'web-push';
import { execute, query } from '@/lib/db';

/**
 * THONG BAO DAY (Web Push, chuan VAPID).
 * Bien moi truong: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...).
 * Chua cau hinh -> tinh nang tu tat, giao dien bao cho nguoi dung.
 *
 * dispatchPendingPushes(): goi moi phut tu tac vu dinh ky (va duoc goi them tu luong SSE).
 */

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushDispatchResult {
  notifications: number;
  sent: number;
  failed: number;
  removed: number;
}

interface PendingNotification {
  id: number;
  user_id: number;
  title: string;
  message: string | null;
  link: string | null;
  notification_type: string;
  created_at: string;
}

interface SubscriptionRow {
  id: number;
  user_id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __hrmVapidReady: boolean | undefined;
  // eslint-disable-next-line no-var
  var __hrmPushLastRun: number | undefined;
}

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

export function isPushConfigured(): boolean {
  return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function ensureVapid(): boolean {
  if (!isPushConfigured()) return false;
  if (!globalThis.__hrmVapidReady) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:admin@hrm.local',
      process.env.VAPID_PUBLIC_KEY as string,
      process.env.VAPID_PRIVATE_KEY as string,
    );
    globalThis.__hrmVapidReady = true;
  }
  return true;
}

export async function saveSubscription(userId: number, sub: PushSubscriptionInput, userAgent: string | null): Promise<void> {
  await execute(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth),
       user_agent = VALUES(user_agent), failed_count = 0`,
    [userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, userAgent?.slice(0, 500) ?? null],
  );
}

export async function removeSubscription(userId: number, endpoint: string): Promise<void> {
  await execute('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [userId, endpoint]);
}

export async function countSubscriptions(userId: number): Promise<number> {
  const rows = await query<{ c: number }>('SELECT COUNT(*) AS c FROM push_subscriptions WHERE user_id = ?', [userId]);
  return Number(rows[0]?.c ?? 0);
}

/**
 * Gui thong bao day cho cac thong bao chua day (24h gan nhat).
 * Moi thong bao chi gui toi thiet bi dang ky TRUOC khi thong bao duoc tao.
 * Danh dau pushed_at cho moi thong bao da xu ly (ke ca nguoi dung khong co thiet bi).
 */
export async function dispatchPendingPushes(limit = 200): Promise<PushDispatchResult> {
  const result: PushDispatchResult = { notifications: 0, sent: 0, failed: 0, removed: 0 };
  const pending = await query<PendingNotification>(
    `SELECT id, user_id, title, message, link, notification_type, created_at FROM notifications
     WHERE pushed_at IS NULL AND created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)
     ORDER BY id LIMIT ?`,
    [limit],
  );
  if (pending.length === 0) return result;
  result.notifications = pending.length;
  const ready = ensureVapid();

  if (ready) {
    const userIds = Array.from(new Set(pending.map((p) => p.user_id)));
    const subs = await query<SubscriptionRow>(
      `SELECT id, user_id, endpoint, p256dh, auth, created_at FROM push_subscriptions
       WHERE user_id IN (${userIds.map(() => '?').join(',')})`,
      userIds,
    );
    for (const n of pending) {
      const targets = subs.filter((s) => s.user_id === n.user_id && s.created_at <= n.created_at);
      if (targets.length === 0) continue;
      const payload = JSON.stringify({
        title: n.title,
        body: n.message ?? '',
        url: n.link ?? '/notifications',
        tag: `hrm-${n.id}`,
        type: n.notification_type,
      });
      for (const s of targets) {
        const subscription: WebPushSubscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
        try {
          await webpush.sendNotification(subscription, payload, { TTL: 3600 });
          await execute('UPDATE push_subscriptions SET last_success_at = NOW(), failed_count = 0 WHERE id = ?', [s.id]);
          result.sent++;
        } catch (err) {
          const status = typeof err === 'object' && err !== null && 'statusCode' in err ? Number((err as { statusCode: number }).statusCode) : 0;
          if (status === 404 || status === 410) {
            await execute('DELETE FROM push_subscriptions WHERE id = ?', [s.id]);
            result.removed++;
          } else {
            await execute('UPDATE push_subscriptions SET failed_count = failed_count + 1 WHERE id = ?', [s.id]);
            result.failed++;
          }
        }
      }
    }
  }
  await execute(`UPDATE notifications SET pushed_at = NOW() WHERE id IN (${pending.map(() => '?').join(',')})`, pending.map((p) => p.id));
  return result;
}

/** Goi "co hoi" tu luong SSE: toi da 1 lan / 15 giay / tien trinh, khong chan luong chinh */
export function dispatchPushesThrottled(): void {
  const now = Date.now();
  if (globalThis.__hrmPushLastRun && now - globalThis.__hrmPushLastRun < 15_000) return;
  globalThis.__hrmPushLastRun = now;
  dispatchPendingPushes().catch((err: unknown) => console.error('[PUSH] Gui thong bao day loi', err));
}
