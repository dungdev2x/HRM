'use client';

import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/client-api';

export function LogoutLink() {
  const router = useRouter();
  async function logout(): Promise<void> {
    await apiRequest('/api/auth/logout', 'POST');
    router.replace('/login');
    router.refresh();
  }
  return (
    <button type="button" onClick={logout} className="text-sm text-slate-500 hover:text-brand-700">
      Đăng xuất
    </button>
  );
}
