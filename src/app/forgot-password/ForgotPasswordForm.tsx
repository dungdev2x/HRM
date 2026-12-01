'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiRequest<null>('/api/auth/forgot-password', 'POST', { email });
    setLoading(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setDone(res.message ?? 'Đã gửi hướng dẫn đặt lại mật khẩu.');
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-md bg-emerald-50 px-3 py-3 text-sm text-emerald-700">{done}</div>
        <p className="text-xs text-slate-500">Không thấy email? Kiểm tra thư mục spam hoặc liên hệ quản trị viên.</p>
        <Link href="/login" className="text-sm text-brand-700 hover:underline">
          ← Quay lại đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-tour="forgot-password-form">
      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {loading ? 'Đang gửi...' : 'Gửi liên kết đặt lại'}
      </button>
      <p className="text-center">
        <Link href="/login" className="text-sm text-slate-500 hover:text-brand-700">
          ← Quay lại đăng nhập
        </Link>
      </p>
    </form>
  );
}
