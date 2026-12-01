import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/AuthCard';
import { TwoFactorPanel } from '@/components/auth/TwoFactorPanel';
import { getCurrentUser } from '@/lib/auth';
import { getUserAuthState, getUserSecurityInfo, mustEnrollTwoFactor } from '@/services/security.service';
import { LogoutLink } from './LogoutLink';

export const metadata: Metadata = { title: 'Thiết lập xác thực 2 bước' };

/** Trang bat buoc cho vai tro yeu cau 2FA (security.require_2fa_roles) */
export default async function SetupTwoFactorPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const state = await getUserAuthState(user.id);
  if (!state || !(await mustEnrollTwoFactor(state))) redirect('/');
  const info = await getUserSecurityInfo(user.id);
  return (
    <AuthCard
      wide
      title="Bật xác thực 2 bước"
      subtitle={`Vai trò ${user.role_name} bắt buộc dùng xác thực 2 bước. Vui lòng thiết lập để tiếp tục sử dụng hệ thống.`}
    >
      <TwoFactorPanel enabled={info.two_factor_enabled} recoveryCodesLeft={info.recovery_codes_left} afterEnableHref="/" />
      <div className="mt-6 border-t border-slate-200 pt-4 text-center">
        <LogoutLink />
      </div>
    </AuthCard>
  );
}
