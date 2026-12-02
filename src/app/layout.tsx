import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { FeedbackProvider } from '@/components/feedback/ConfirmProvider';
import { UiPrefsProvider } from '@/components/providers/UiPrefsProvider';
import { getLocale } from '@/i18n/server';
import { DEV_SW_CLEANUP_SCRIPT, resolveBrand, THEME_SCRIPT } from '@/lib/appearance';
import { getAppearance } from '@/services/appearance.service';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { app_name } = await getAppearance();
  return {
    title: { default: `${app_name} - Quản lý nhân sự`, template: `%s | ${app_name}` },
    description: 'Hệ thống quản lý nhân sự, chấm công, lương và tài chính',
    applicationName: app_name,
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f6fa' },
    { media: '(prefers-color-scheme: dark)', color: '#0c0e14' },
  ],
};

/** Dev khong bat SW (xem usePwa) -> don SW cu de tranh vong tai lai trang */
const DEV_WITHOUT_SW = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_SW_DEV !== '1';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [appearance, locale] = await Promise.all([getAppearance(), getLocale()]);
  const brand = resolveBrand(appearance);
  const brandVars = { '--brand-base': brand.base, '--brand-strong': brand.strong } as CSSProperties;

  return (
    // Che do giao dien do THEME_SCRIPT quyet dinh tren trinh duyet (localStorage) truoc khi trang hien,
    // nen lop .dark / data-theme-mode tren <html> khac ban render cua server -> suppressHydrationWarning.
    <html
      lang={locale}
      data-default-theme={appearance.default_theme}
      data-allow-user-theme={appearance.allow_user_theme ? '1' : '0'}
      style={brandVars}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {DEV_WITHOUT_SW && <script dangerouslySetInnerHTML={{ __html: DEV_SW_CLEANUP_SCRIPT }} />}
      </head>
      <body>
        <UiPrefsProvider locale={locale} appearance={appearance}>
          <FeedbackProvider>{children}</FeedbackProvider>
        </UiPrefsProvider>
      </body>
    </html>
  );
}
