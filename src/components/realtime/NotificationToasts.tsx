'use client';

import { useRouter } from 'next/navigation';
import type { LiveNotification } from './useNotificationStream';

const TONE: Record<string, string> = {
  approval: 'border-l-violet-500',
  success: 'border-l-emerald-500',
  warning: 'border-l-amber-500',
  info: 'border-l-brand-500',
};

/** Ngan xep thong bao noi o goc phai duoi (toi da 3, tu an sau 6 giay) */
export function NotificationToasts({ toasts, onDismiss }: { toasts: LiveNotification[]; onDismiss: (id: number) => void }) {
  const router = useRouter();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed right-4 bottom-4 z-[55] flex w-80 flex-col gap-2" aria-live="polite" role="region" aria-label="Thông báo mới">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`card flex items-start gap-3 border-l-4 p-3 shadow-lg ${TONE[t.type] ?? TONE.info}`}
          role="status"
        >
          <button
            type="button"
            className="min-w-0 flex-1 text-left"
            onClick={() => {
              onDismiss(t.id);
              router.push(t.link ?? '/notifications');
            }}
          >
            <p className="truncate text-sm font-semibold text-slate-900">{t.title}</p>
            {t.message && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{t.message}</p>}
          </button>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng thông báo"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
