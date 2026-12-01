import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthCard } from '@/components/auth/AuthCard';
import { isResetTokenValid, passwordPolicyHint } from '@/services/security.service';
import { ResetPasswordForm } from './ResetPasswordForm';

export const metadata: Metadata = { title: 'Đặt lại mật khẩu' };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams;
  const [valid, hint] = await Promise.all([isResetTokenValid(token), passwordPolicyHint()]);
  return (
    <AuthCard title="Đặt lại mật khẩu" subtitle={valid ? 'Nhập mật khẩu mới cho tài khoản của bạn' : undefined}>
      {valid ? (
        <ResetPasswordForm token={token} hint={hint} />
      ) : (
        <div className="space-y-4 text-center">
          <div className="rounded-md bg-red-50 px-3 py-3 text-sm text-red-700">
            Liên kết đặt lại mật khẩu không hợp lệ, đã được sử dụng hoặc đã hết hạn (hiệu lực 30 phút).
          </div>
          <Link href="/forgot-password" className="text-sm text-brand-700 hover:underline">
            Yêu cầu liên kết mới
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
