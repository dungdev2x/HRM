import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { UiPrefsProvider } from '@/components/providers/UiPrefsProvider';
import { getUiPreferences } from '@/i18n/server';
import { BRAND_PRESETS, SYSTEM_THEME_SCRIPT } from '@/lib/appearance';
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
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#111a2b' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [appearance, prefs] = await Promise.all([getAppearance(), getUiPreferences()]);
  const brand = BRAND_PRESETS[appearance.brand_color];
  const brandVars = { '--brand-base': brand.base, '--brand-strong': brand.strong } as CSSProperties;

  return (
    // suppressHydrationWarning: (1) tien ich trinh duyet hay chen thuoc tinh vao <html>;
    // (2) che do 'system' do script ben duoi dat lop .dark truoc khi React hydrate.
    <html
      lang={prefs.locale}
      className={prefs.theme === 'dark' ? 'dark' : undefined}
      data-theme-mode={prefs.theme}
      style={brandVars}
      suppressHydrationWarning
    >
      <head>
        {prefs.theme === 'system' && <script dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }} />}
      </head>
      <body>
        <UiPrefsProvider locale={prefs.locale} theme={prefs.theme} appearance={appearance}>
          {children}
        </UiPrefsProvider>
      </body>
    </html>
  );
}
