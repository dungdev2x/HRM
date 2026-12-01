'use client';

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CommandPalette, usePaletteShortcutLabel } from '@/components/command/CommandPalette';
import { usePwa } from '@/components/pwa/usePwa';
import { NotificationToasts } from '@/components/realtime/NotificationToasts';
import { useNotificationStream } from '@/components/realtime/useNotificationStream';
import { TourMenu } from '@/components/tour/TourMenu';
import { apiRequest } from '@/lib/client-api';
import type { SessionUser } from '@/types';
import { PreferencesSwitcher } from '@/components/providers/PreferencesSwitcher';
import { ThemeModeToggle } from '@/components/providers/ThemeModeToggle';
import { useT } from '@/components/providers/UiPrefsProvider';
import { Icon } from './icons';
import type { NavGroup } from './navigation';

export interface TopbarProps {
  user: SessionUser;
  unreadCount: number;
  collapsed: boolean;
  /** Menu da loc theo quyen (dung cho bang lenh Ctrl+K) */
  navigation: NavGroup[];
  /** Bam nut menu: thu gon/mo rong sidebar (man hinh lon) hoac mo ngan keo (man hinh nho) */
  onToggleSidebar: () => void;
}

export function Topbar({ user, unreadCount, collapsed, navigation, onToggleSidebar }: TopbarProps) {
  const t = useT();
  const router = useRouter();
  const { unread, toasts, dismiss } = useNotificationStream(unreadCount);
  const pwa = usePwa();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const shortcut = usePaletteShortcutLabel();

  async function logout(): Promise<void> {
    await apiRequest('/api/auth/logout', 'POST');
    router.replace('/login');
    router.refresh();
  }
  const badge = unread > 99 ? '99+' : String(unread);
  const pushOn = pwa.push === 'on';
  const pushUsable = pwa.push === 'on' || pwa.push === 'off';

  return (
    <>
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onToggleSidebar}
        data-tour="topbar-toggle"
        className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
        title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
      >
        <Icon name="menu" />
      </button>

      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        data-tour="topbar-search"
        className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-500 hover:border-slate-300 hover:bg-white sm:w-72"
        aria-label="Tìm kiếm và lệnh nhanh"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
          <path
            fillRule="evenodd"
            d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
            clipRule="evenodd"
          />
        </svg>
        <span className="hidden flex-1 truncate text-left sm:block">Tìm kiếm…</span>
        <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:block">{shortcut}</kbd>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <div className="hidden sm:block" data-tour="topbar-theme">
          <ThemeModeToggle />
        </div>
        <TourMenu />
        <Link
          href="/notifications"
          data-tour="topbar-bell"
          className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          aria-label={unread > 0 ? `Thông báo: ${unread} chưa đọc` : 'Thông báo'}
          title="Thông báo"
        >
          <Icon name="bell" className="h-6 w-6" />
          {unread > 0 && (
            <span className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-white">
              {badge}
            </span>
          )}
        </Link>

        <Menu as="div" className="relative" data-tour="topbar-user">
          <MenuButton className="flex items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-slate-100 data-open:bg-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
              {user.full_name.charAt(0).toUpperCase()}
            </span>
            <span className="hidden sm:block">
              <span className="block text-sm font-medium text-slate-800">{user.full_name}</span>
              <span className="block text-xs text-slate-500">{user.role_name}</span>
            </span>
            <Icon name="chevronDown" className="hidden h-4 w-4 text-slate-400 sm:block" />
          </MenuButton>
          <MenuItems
            anchor="bottom end"
            transition
            className="z-50 w-72 rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg [--anchor-gap:6px] focus:outline-none data-closed:scale-95 data-closed:opacity-0 transition duration-100 ease-out"
          >
            <div className="border-b border-slate-100 px-4 py-3">
              <p className="font-medium text-slate-800">{user.full_name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
              <p className="mt-1 text-xs text-brand-700">{user.role_name}</p>
            </div>
            {/* Giao dien Sang / Toi / Theo he thong + ngon ngu */}
            <div className="border-b border-slate-100">
              <PreferencesSwitcher />
            </div>
            <MenuItem>
              <Link href="/profile" className="flex items-center gap-2 px-4 py-2 text-slate-700 data-focus:bg-slate-50">
                <Icon name="userCircle" className="h-4 w-4 text-slate-400" />
                {t('shell.my_profile')}
              </Link>
            </MenuItem>
            <MenuItem>
              <Link href="/notifications" className="flex items-center gap-2 px-4 py-2 text-slate-700 data-focus:bg-slate-50">
                <Icon name="bell" className="h-4 w-4 text-slate-400" />
                {t('shell.notifications')}
                {unread > 0 && <span className="ml-auto rounded-full bg-red-50 px-1.5 text-xs font-medium text-red-600">{badge}</span>}
              </Link>
            </MenuItem>

            <div className="my-1 border-t border-slate-100" />
            {/* Thong bao day tren thiet bi nay */}
            <MenuItem disabled={!pushUsable}>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  void pwa.togglePush();
                }}
                className="flex w-full items-start gap-2 px-4 py-2 text-left text-slate-700 data-disabled:cursor-not-allowed data-disabled:opacity-60 data-focus:bg-slate-50"
              >
                <Icon name="bell" className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block">Nhận thông báo đẩy trên thiết bị này</span>
                  {pwa.pushMessage && <span className="block text-xs text-slate-500">{pwa.pushMessage}</span>}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${pushOn ? 'bg-brand-600' : 'bg-slate-300'}`}
                >
                  <span className={`h-4 w-4 rounded-full bg-white shadow transition ${pushOn ? 'translate-x-4' : ''}`} />
                </span>
                <span className="sr-only">{pwa.push === 'busy' ? 'Đang xử lý' : pushOn ? 'Đang bật' : 'Đang tắt'}</span>
              </button>
            </MenuItem>
            {pwa.canInstall && (
              <MenuItem>
                <button
                  type="button"
                  onClick={() => void pwa.install()}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-brand-700 data-focus:bg-slate-50"
                >
                  <Icon name="computer" className="h-4 w-4" />
                  Cài ứng dụng lên thiết bị
                </button>
              </MenuItem>
            )}
            {pwa.showIosHint && (
              <p className="px-4 py-2 text-xs text-slate-500">
                Cài lên iPhone/iPad: bấm <strong>Chia sẻ</strong> → <strong>Thêm vào MH chính</strong>.
              </p>
            )}

            <div className="my-1 border-t border-slate-100" />
            <MenuItem>
              <button type="button" onClick={logout} className="flex w-full items-center gap-2 px-4 py-2 text-left text-red-600 data-focus:bg-red-50">
                <Icon name="logout" className="h-4 w-4" />
                {t('shell.logout')}
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>
      </div>

    </header>
    {/* Dat ngoai header: backdrop-blur cua header tao khung chua cho phan tu fixed */}
    <CommandPalette navigation={navigation} open={paletteOpen} onOpenChange={setPaletteOpen} />
    <NotificationToasts toasts={toasts} onDismiss={dismiss} />
    </>
  );
}
