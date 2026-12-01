'use client';

import { apiRequest } from '@/lib/client-api';

export function LogoutLink() {
  async function logout(): Promise<void> {
    await apiRequest('/api/auth/logout', 'POST');
    window.location.href = '/login';
  }
  return (
    <button type="button" onClick={logout} className="text-sm text-slate-500 hover:text-brand-700">
      Đăng xuất
    </button>
  );
}
