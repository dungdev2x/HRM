'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';
import type { SessionUser } from '@/types';

interface LoginResponse {
  requires_2fa: boolean;
  user: SessionUser | null;
}

export function LoginForm({ next }: { next: string }) {
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmitPassword(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiRequest<LoginResponse>('/api/auth/login', 'POST', { email, password });
    setLoading(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    if (res.data.requires_2fa) {
      setStep('code');
      return;
    }
    window.location.href = next;
  }

  async function onSubmitCode(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiRequest<SessionUser>('/api/auth/2fa/verify', 'POST', { code });
    setLoading(false);
    if (!res.success) {
      setError(res.error);
      if (res.error.includes('hết hạn') || res.error.includes('tạm khóa')) {
        setStep('password');
        setCode('');
      }
      return;
    }
    window.location.href = next;
  }

  if (step === 'code') {
    return (
      <form onSubmit={onSubmitCode} className="space-y-4" data-tour="login-2fa">
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-700">
          Tài khoản đã bật xác thực 2 bước. Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…) và nhập mã 6 số.
        </div>
        <div>
          <label className="label" htmlFor="code">
            Mã xác thực
          </label>
          <input
            id="code"
            className="input text-center font-mono text-lg tracking-[0.3em]"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            required
            autoFocus
          />
          <p className="mt-1 text-xs text-slate-500">Mất điện thoại? Nhập một mã khôi phục (dạng xxxx-xxxx).</p>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {loading ? 'Đang kiểm tra...' : 'Xác nhận'}
        </button>
        <button
          type="button"
          onClick={() => {
            setStep('password');
            setCode('');
            setError(null);
          }}
          className="w-full text-center text-sm text-slate-500 hover:text-brand-700"
        >
          ← Quay lại đăng nhập
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmitPassword} className="space-y-4" data-tour="login-form">
      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="text-sm font-medium text-slate-700" htmlFor="password">
            Mật khẩu
          </label>
          <Link href="/forgot-password" className="text-xs text-brand-700 hover:underline">
            Quên mật khẩu?
          </Link>
        </div>
        <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
      </button>
      <p className="text-center text-xs text-slate-400">Tài khoản mẫu: admin@hrm.local / Admin@123</p>
    </form>
  );
}
