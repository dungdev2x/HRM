'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';
import type { SessionUser } from '@/types';

interface LoginResponse {
  requires_2fa: boolean;
  user: SessionUser | null;
}

interface DemoAccount {
  role: string;
  email: string;
  password: string;
}

/** Tai khoan mau tao boi `npm run db:seed` */
const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'Quản trị', email: 'admin@hrm.local', password: 'Admin@123' },
  { role: 'Nhân sự', email: 'hr@hrm.local', password: 'Hrm@12345' },
  { role: 'Kế toán', email: 'ketoan@hrm.local', password: 'Hrm@12345' },
  { role: 'Quản lý', email: 'quanly@hrm.local', password: 'Hrm@12345' },
  { role: 'Nhân viên', email: 'nhanvien@hrm.local', password: 'Hrm@12345' },
];

const SUBMIT_CLASS =
  'flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60';

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />;
}

export function LoginForm({ next, showDemoAccounts = false }: { next: string; showDemoAccounts?: boolean }) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const loading = submitting || navigating;

  /** Chuyen trang phia client (khong tai lai ca tai lieu -> khong co icon xoay tren tab trinh duyet) */
  function goNext() {
    startNavigation(() => {
      router.replace(next);
      router.refresh();
    });
  }

  async function onSubmitPassword(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await apiRequest<LoginResponse>('/api/auth/login', 'POST', { email, password });
    setSubmitting(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    if (res.data.requires_2fa) {
      setStep('code');
      return;
    }
    goNext();
  }

  async function onSubmitCode(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await apiRequest<SessionUser>('/api/auth/2fa/verify', 'POST', { code });
    setSubmitting(false);
    if (!res.success) {
      setError(res.error);
      if (res.error.includes('hết hạn') || res.error.includes('tạm khóa')) {
        setStep('password');
        setCode('');
      }
      return;
    }
    goNext();
  }

  if (step === 'code') {
    return (
      <form onSubmit={onSubmitCode} className="space-y-4" data-tour="login-2fa">
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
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
        <button type="submit" disabled={loading} className={SUBMIT_CLASS}>
          {loading && <Spinner />}
          {navigating ? 'Đang chuyển trang...' : submitting ? 'Đang kiểm tra...' : 'Xác nhận'}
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
    <div className="space-y-6">
      <form onSubmit={onSubmitPassword} className="space-y-4" data-tour="login-form">
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            placeholder="ban@congty.vn"
            required
            autoFocus
          />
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
          <input
            id="password"
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <button type="submit" disabled={loading} className={SUBMIT_CLASS}>
          {loading && <Spinner />}
          {navigating ? 'Đang chuyển trang...' : submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>

      {showDemoAccounts && (
        <div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            Tài khoản demo — bấm để điền nhanh
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                title={a.email}
                onClick={() => {
                  setEmail(a.email);
                  setPassword(a.password);
                  setError(null);
                }}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  email === a.email
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-slate-200 text-slate-600 hover:border-brand-300 hover:text-brand-700'
                }`}
              >
                {a.role}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
