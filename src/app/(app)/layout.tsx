import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { SIDEBAR_COOKIE } from '@/components/layout/constants';
import { navigationFor } from '@/components/layout/navigation';
import { NavigationProvider } from '@/components/layout/NavigationContext';
import { SectionTabs } from '@/components/layout/SectionTabs';
import { requirePageAccess } from '@/lib/auth';
import { queryScalar } from '@/lib/db';
import { getToursWithStatus } from '@/services/tour.service';
import { getLocale } from '@/i18n/server';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requirePageAccess();
  const [unreadRaw, store, tours, locale] = await Promise.all([
    queryScalar<number>('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0', [user.id]),
    cookies(),
    getToursWithStatus(user),
    getLocale(),
  ]);
  const navigation = navigationFor(user.role, locale);
  return (
    <AppShell
      user={user}
      unreadCount={Number(unreadRaw ?? 0)}
      navigation={navigation}
      initialCollapsed={store.get(SIDEBAR_COOKIE)?.value === 'collapsed'}
      tours={tours}
    >
      <NavigationProvider groups={navigation}>
        <SectionTabs groups={navigation} />
        {children}
      </NavigationProvider>
    </AppShell>
  );
}
