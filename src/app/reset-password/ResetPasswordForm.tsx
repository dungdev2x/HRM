'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';

export function ResetPasswordForm({ token, hint }: { token: string; hint: string }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setErrors({});
    const res = await apiRequest<null>('/api/auth/reset-password', 'POST', { token, new_password: password, confirm_password: confirm });
    setLoading(false);
    if (!res.success) {
      setError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-md bg-emerald-50 px-3 py-3 text-sm text-emerald-700">
          Đặt lại mật khẩu thành công. Mọi phiên đăng nhập cũ đã bị đăng xuất.
        </div>
        <Link href="/login" className="inline-block rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700">
          Đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-tour="reset-password-form">
      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div>
        <label className="label" htmlFor="new_password">
          Mật khẩu mới
        </label>
        <input id="new_password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
        {errors.new_password?.map((m) => (
          <p key={m} className="mt-1 text-xs text-red-600">
            {m}
          </p>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="confirm_password">
          Nhập lại mật khẩu mới
        </label>
        <input id="confirm_password" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        {errors.confirm_password?.map((m) => (
          <p key={m} className="mt-1 text-xs text-red-600">
            {m}
          </p>
        ))}
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {loading ? 'Đang lưu...' : 'Đặt mật khẩu mới'}
      </button>
    </form>
  );
}
