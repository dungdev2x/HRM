'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Thong bao nhan duoc theo thoi gian thuc */
export interface LiveNotification {
  id: number;
  title: string;
  message: string | null;
  link: string | null;
  type: string;
  created_at: string;
}

interface PagedNotifications {
  success: boolean;
  data?: { items: LiveNotification[]; total: number };
}

interface PolledItem {
  id: number;
  title: string;
  message: string | null;
  link: string | null;
  notification_type: string;
  created_at: string;
}

const POLL_FALLBACK_MS = 30_000;
const MAX_TOASTS = 3;
/** Loai thong bao lam moi du lieu trang (trang thai don vua doi) */
const REFRESH_TYPES = new Set(['approval', 'success']);

export interface NotificationStreamState {
  unread: number;
  /** Cap nhat so chua doc tai cho (vd vua danh dau da doc trong popover) */
  setUnread: (n: number | ((prev: number) => number)) => void;
  /** Tang moi khi co thong bao moi -> popover dang mo tai lai danh sach */
  revision: number;
  toasts: LiveNotification[];
  dismiss: (id: number) => void;
}

/**
 * Nhan thong bao thoi gian thuc qua SSE (/api/notifications/stream).
 * Neu EventSource loi lien tuc -> chuyen sang hoi dinh ky 30s.
 */
export function useNotificationStream(initialUnread: number): NotificationStreamState {
  const router = useRouter();
  const [unread, setUnread] = useState(initialUnread);
  const [toasts, setToasts] = useState<LiveNotification[]>([]);
  const [revision, setRevision] = useState(0);
  const lastIdRef = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => setUnread(initialUnread), [initialUnread]);

  const dismiss = useCallback((id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
  }, []);

  const pushToast = useCallback(
    (n: LiveNotification) => {
      if (n.id <= lastIdRef.current) return;
      lastIdRef.current = n.id;
      setRevision((r) => r + 1);
      setToasts((ts) => [n, ...ts.filter((t) => t.id !== n.id)].slice(0, MAX_TOASTS));
      timers.current.set(
        n.id,
        setTimeout(() => dismiss(n.id), 6000),
      );
      if (REFRESH_TYPES.has(n.type)) router.refresh();
    },
    [dismiss, router],
  );

  useEffect(() => {
    let source: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let errors = 0;
    let stopped = false;
    const timerMap = timers.current;

    const startPolling = (): void => {
      if (pollTimer) return;
      const tick = async (): Promise<void> => {
        try {
          const res = await fetch('/api/notifications?unread=1&pageSize=5', { cache: 'no-store' });
          const json = (await res.json()) as PagedNotifications;
          if (!json.success || !json.data) return;
          setUnread(json.data.total);
          const items = (json.data.items as unknown as PolledItem[])
            .map<LiveNotification>((i) => ({
              id: i.id,
              title: i.title,
              message: i.message,
              link: i.link,
              type: i.notification_type,
              created_at: i.created_at,
            }))
            .sort((a, b) => a.id - b.id);
          if (lastIdRef.current === 0) {
            lastIdRef.current = items.length ? items[items.length - 1].id : 0;
            return;
          }
          items.forEach(pushToast);
        } catch {
          /* bo qua, thu lai lan sau */
        }
      };
      void tick();
      pollTimer = setInterval(() => void tick(), POLL_FALLBACK_MS);
    };

    if (typeof EventSource === 'undefined') {
      startPolling();
    } else {
      source = new EventSource('/api/notifications/stream');
      source.addEventListener('notification', (e) => {
        errors = 0;
        try {
          pushToast(JSON.parse((e as MessageEvent<string>).data) as LiveNotification);
        } catch {
          /* du lieu loi */
        }
      });
      source.addEventListener('unread', (e) => {
        errors = 0;
        setUnread(Number((e as MessageEvent<string>).data) || 0);
      });
      source.onerror = () => {
        errors++;
        // Trinh duyet tu ket noi lai; neu that bai nhieu lan -> chuyen sang hoi dinh ky
        if (errors >= 3 && !stopped) {
          source?.close();
          source = null;
          startPolling();
        }
      };
    }

    return () => {
      stopped = true;
      source?.close();
      if (pollTimer) clearInterval(pollTimer);
      timerMap.forEach((t) => clearTimeout(t));
      timerMap.clear();
    };
  }, [pushToast]);

  return { unread, setUnread, revision, toasts, dismiss };
}
