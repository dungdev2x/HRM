'use client';

import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/layout/icons';
import { apiRequest } from '@/lib/client-api';
import type { Notification, NotificationType, Paginated } from '@/types';

const PAGE_SIZE = 8;

/** Mau / ky hieu theo loai thong bao (mau co dinh, khong phu thuoc che do toi) */
const TYPE_STYLE: Record<NotificationType, { dot: string; ring: string; glyph: string }> = {
  info: { dot: 'bg-[#3b82f6]', ring: 'bg-[#3b82f6]/12 text-[#3b82f6]', glyph: 'i' },
  success: { dot: 'bg-[#10b981]', ring: 'bg-[#10b981]/12 text-[#10b981]', glyph: '✓' },
  warning: { dot: 'bg-[#f59e0b]', ring: 'bg-[#f59e0b]/15 text-[#d97706]', glyph: '!' },
  approval: { dot: 'bg-[#8b5cf6]', ring: 'bg-[#8b5cf6]/12 text-[#8b5cf6]', glyph: '⇄' },
};

/** "vừa xong", "5 phút trước", "3 giờ trước", "2 ngày trước", sau 7 ngày -> ngay thang */
function timeAgo(value: string): string {
  const date = new Date(value.replace(' ', 'T'));
  const diff = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'vừa xong';
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

export interface NotificationPopoverProps {
  unread: number;
  setUnread: (n: number | ((prev: number) => number)) => void;
  /** Doi khi co thong bao moi (tu SSE) -> tai lai danh sach neu dang mo */
  revision: number;
}

/** Chuong thong bao tren thanh tren cung: bam mo popover tom tat, "Xem tất cả" -> /notifications */
export function NotificationPopover({ unread, setUnread, revision }: NotificationPopoverProps) {
  const badge = unread > 99 ? '99+' : String(unread);
  return (
    <Popover className="relative" data-tour="topbar-bell">
      <PopoverButton
        className="relative rounded-full p-2 text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-brand-500 data-open:bg-slate-100 data-open:text-slate-800"
        aria-label={unread > 0 ? `Thông báo: ${unread} chưa đọc` : 'Thông báo'}
        title="Thông báo"
      >
        <Icon name="bell" className="h-6 w-6" />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-white">
            {badge}
          </span>
        )}
      </PopoverButton>
      <PopoverPanel
        anchor="bottom end"
        transition
        className="z-50 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl [--anchor-gap:8px] focus:outline-none data-closed:-translate-y-1 data-closed:opacity-0 transition duration-150 ease-out"
      >
        {({ close }) => <PanelBody unread={unread} setUnread={setUnread} revision={revision} close={close} />}
      </PopoverPanel>
    </Popover>
  );
}

function PanelBody({ unread, setUnread, revision, close }: NotificationPopoverProps & { close: () => void }) {
  const router = useRouter();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<Paginated<Notification>>(`/api/notifications?pageSize=${PAGE_SIZE}${tab === 'unread' ? '&unread=1' : ''}`, 'GET');
    if (res.success) {
      setItems(res.data.items);
      setError(null);
    } else setError(res.error);
  }, [tab]);

  // Mo popover / doi tab / co thong bao moi -> tai lai
  useEffect(() => {
    void load();
  }, [load, revision]);

  async function markAllRead(): Promise<void> {
    const res = await apiRequest('/api/notifications/read-all', 'POST');
    if (!res.success) return setError(res.error);
    setUnread(0);
    setItems((list) => (tab === 'unread' ? [] : (list ?? []).map((n) => ({ ...n, is_read: true }))));
    router.refresh();
  }

  async function open(n: Notification): Promise<void> {
    if (!n.is_read) {
      setItems((list) => (list ?? []).map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      void apiRequest(`/api/notifications/${n.id}/read`, 'POST');
    }
    if (n.link) {
      close();
      router.push(n.link);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 pt-3.5 pb-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">Thông báo</p>
          <p className="text-xs text-slate-500">{unread > 0 ? `${unread} chưa đọc` : 'Bạn đã đọc hết thông báo'}</p>
        </div>
        {unread > 0 && (
          <button type="button" onClick={() => void markAllRead()} className="rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
            Đánh dấu đã đọc tất cả
          </button>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-100 px-3 py-1.5" role="tablist">
        {(
          [
            ['all', 'Tất cả'],
            ['unread', 'Chưa đọc'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => {
              setItems(null);
              setTab(key);
            }}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${tab === key ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="scrollbar-hover max-h-[min(26rem,60vh)] overflow-y-auto">
        {error ? (
          <p className="px-4 py-8 text-center text-sm text-red-600">{error}</p>
        ) : items === null ? (
          <ul className="divide-y divide-slate-100" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="flex animate-pulse gap-3 px-4 py-3">
                <span className="h-8 w-8 shrink-0 rounded-full bg-slate-100" />
                <span className="flex-1 space-y-2 pt-1">
                  <span className="block h-3 w-3/4 rounded bg-slate-100" />
                  <span className="block h-3 w-1/2 rounded bg-slate-100" />
                </span>
              </li>
            ))}
          </ul>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Icon name="bell" className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-medium text-slate-700">{tab === 'unread' ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'}</p>
            <p className="mt-1 text-xs text-slate-500">Thông báo mới sẽ hiện ở đây ngay khi có.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((n) => {
              const style = TYPE_STYLE[n.notification_type] ?? TYPE_STYLE.info;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void open(n)}
                    className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${n.is_read ? '' : 'bg-brand-50/60'}`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${style.ring}`} aria-hidden="true">
                      {style.glyph}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.is_read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</span>
                      {n.message && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{n.message}</span>}
                      <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                    </span>
                    {!n.is_read && <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${style.dot}`} aria-label="Chưa đọc" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Link
        href="/notifications"
        onClick={() => close()}
        className="block border-t border-slate-100 px-4 py-2.5 text-center text-sm font-medium text-brand-700 hover:bg-slate-50"
      >
        Xem tất cả
      </Link>
    </>
  );
}
