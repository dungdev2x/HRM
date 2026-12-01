import type { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query, queryScalar } from '@/lib/db';
import { dispatchPushesThrottled } from '@/services/push.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const POLL_MS = 3000;
const HEARTBEAT_MS = 20000;

/** Ban ghi thong bao gui qua luong su kien */
export interface StreamNotification {
  id: number;
  title: string;
  message: string | null;
  link: string | null;
  type: string;
  created_at: string;
}

/**
 * GET /api/notifications/stream  (Server-Sent Events)
 * - event: notification  -> thong bao moi (data JSON StreamNotification, id = id thong bao)
 * - event: unread        -> so thong bao chua doc
 * - ": ping" moi 20s de giu ket noi
 * Ho tro header Last-Event-ID (hoac ?last_id=) de khong bo sot khi ket noi lai.
 */
export async function GET(req: NextRequest): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  const lastHeader = req.headers.get('last-event-id') ?? req.nextUrl.searchParams.get('last_id');
  let lastId = Number(lastHeader) || 0;
  if (!lastId) {
    // Ket noi moi: chi day thong bao phat sinh tu bay gio
    lastId = Number((await queryScalar<number>('SELECT COALESCE(MAX(id), 0) FROM notifications WHERE user_id = ?', [user.id])) ?? 0);
  }

  const encoder = new TextEncoder();
  let closed = false;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let beatTimer: ReturnType<typeof setInterval> | undefined;
  let lastUnread = -1;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };
      const close = (): void => {
        if (closed) return;
        closed = true;
        clearTimeout(pollTimer);
        clearInterval(beatTimer);
        try {
          controller.close();
        } catch {
          /* da dong */
        }
      };

      send('retry: 5000\n\n');

      const poll = async (): Promise<void> => {
        if (closed) return;
        try {
          const rows = await query<StreamNotification>(
            `SELECT id, title, message, link, notification_type AS type, created_at FROM notifications
             WHERE user_id = ? AND id > ? ORDER BY id LIMIT 20`,
            [user.id, lastId],
          );
          for (const r of rows) {
            lastId = r.id;
            send(`id: ${r.id}\nevent: notification\ndata: ${JSON.stringify(r)}\n\n`);
          }
          const unread = Number(
            (await queryScalar<number>('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0', [user.id])) ?? 0,
          );
          if (unread !== lastUnread) {
            lastUnread = unread;
            send(`event: unread\ndata: ${unread}\n\n`);
          }
          if (rows.length > 0) dispatchPushesThrottled();
        } catch (err) {
          console.error('[SSE] Loi doc thong bao', err);
        }
        if (!closed) pollTimer = setTimeout(() => void poll(), POLL_MS);
      };
      void poll();
      beatTimer = setInterval(() => send(': ping\n\n'), HEARTBEAT_MS);
      req.signal.addEventListener('abort', close);
    },
    cancel() {
      closed = true;
      clearTimeout(pollTimer);
      clearInterval(beatTimer);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
