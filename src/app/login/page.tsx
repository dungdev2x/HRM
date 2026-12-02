import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/AuthCard';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập' };

/** Bat / tat khoi "Tài khoản demo" tren trang dang nhap (mac dinh bat vi day la he thong demo) */
const SHOW_DEMO_ACCOUNTS = process.env.NEXT_PUBLIC_DEMO_ACCOUNTS !== 'false';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthCard title="Đăng nhập" subtitle="Đăng nhập bằng tài khoản được cấp để truy cập hệ thống.">
      <LoginForm next={next && next.startsWith('/') ? next : '/'} showDemoAccounts={SHOW_DEMO_ACCOUNTS} />
    </AuthCard>
  );
}
