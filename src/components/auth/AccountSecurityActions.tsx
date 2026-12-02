'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { apiRequest } from '@/lib/client-api';

/** Bat/tat nhan email thong bao + dang xuat moi thiet bi (trang Ho so) */
export function AccountSecurityActions({ emailEnabled }: { emailEnabled: boolean }) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const [email, setEmail] = useState(emailEnabled);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggleEmail(next: boolean): Promise<void> {
    setBusy(true);
    const res = await apiRequest<{ email_enabled: boolean }>('/api/auth/notification-settings', 'PUT', { email_enabled: next });
    setBusy(false);
    if (!res.success) return setMsg(res.error);
    setEmail(next);
    setMsg(res.message ?? null);
  }

  async function logoutAll(): Promise<void> {
    if (
      !(await confirm({
        title: 'Đăng xuất khỏi mọi thiết bị',
        description: 'Tất cả phiên đăng nhập, kể cả trên thiết bị này, sẽ kết thúc. Bạn cần đăng nhập lại để tiếp tục sử dụng.',
        confirmLabel: 'Đăng xuất tất cả',
        tone: 'warning',
      }))
    )
      return;
    setBusy(true);
    const res = await apiRequest('/api/auth/logout-all', 'POST', {});
    setBusy(false);
    if (!res.success) return setMsg(res.error);
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className="space-y-4" data-tour="profile-security-actions">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={email}
          disabled={busy}
          onChange={(e) => toggleEmail(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand-600"
        />
        <span>
          <span className="font-medium text-slate-800">Nhận thông báo qua email</span>
          <span className="block text-xs text-slate-500">Đơn cần duyệt, kết quả duyệt, cảnh báo hợp đồng / thử việc…</span>
        </span>
      </label>
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={logoutAll}
          disabled={busy}
          className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60"
        >
          Đăng xuất khỏi mọi thiết bị
        </button>
        <p className="mt-1 text-xs text-slate-500">Dùng khi nghi ngờ lộ mật khẩu hoặc quên đăng xuất trên máy khác.</p>
      </div>
      {msg && <p className="text-xs text-emerald-700">{msg}</p>}
    </div>
  );
}
