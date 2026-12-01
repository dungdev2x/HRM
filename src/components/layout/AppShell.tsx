'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { TourProvider } from '@/components/tour/TourProvider';
import type { TourWithStatus } from '@/tours/types';
import type { SessionUser } from '@/types';
import { SIDEBAR_COOKIE } from './constants';
import type { NavGroup } from './navigation';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';


export interface AppShellProps {
  user: SessionUser;
  unreadCount: number;
  navigation: NavGroup[];
  initialCollapsed: boolean;
  /** Tour huong dan phu hop quyen nguoi dung */
  tours: TourWithStatus[];
  children: ReactNode;
}

/** Khung ung dung: sidebar + thanh tren cung + noi dung */
export function AppShell({ user, unreadCount, navigation, initialCollapsed, tours, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  // Dong ngan keo khi chuyen trang
  useEffect(() => setMobileOpen(false), [pathname]);

  function toggle(): void {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      const next = !collapsed;
      setCollapsed(next);
      document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'expanded'}; path=/; max-age=31536000; samesite=lax`;
    } else {
      setMobileOpen((o) => !o);
    }
  }

  return (
    <TourProvider tours={tours}>
    <div className="min-h-screen">
      <Sidebar groups={navigation} collapsed={collapsed} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className={`transition-[padding] duration-200 ${collapsed ? 'lg:pl-16' : 'lg:pl-64'}`}>
        <Topbar user={user} unreadCount={unreadCount} collapsed={collapsed} navigation={navigation} onToggleSidebar={toggle} />
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6">{children}</main>
      </div>
    </div>
    </TourProvider>
  );
}
