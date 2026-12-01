import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { UiPrefsProvider } from '@/components/providers/UiPrefsProvider';
import { getLocale } from '@/i18n/server';
import { BRAND_PRESETS, THEME_SCRIPT } from '@/lib/appearance';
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

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [appearance, locale] = await Promise.all([getAppearance(), getLocale()]);
  const brand = BRAND_PRESETS[appearance.brand_color] ?? BRAND_PRESETS.indigo;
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
      </head>
      <body>
        <UiPrefsProvider locale={locale} appearance={appearance}>
          {children}
        </UiPrefsProvider>
      </body>
    </html>
  );
}
