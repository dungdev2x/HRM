import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/AuthCard';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export const metadata: Metadata = { title: 'Quên mật khẩu' };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Quên mật khẩu" subtitle="Nhập email đăng nhập, chúng tôi sẽ gửi liên kết đặt lại mật khẩu">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
