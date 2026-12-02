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
  /** Chu viet tat tren bieu tuong */
  short: string;
  /** Mau nen bieu tuong (co dinh, khong doi theo che do toi) */
  tone: string;
}

/** Tai khoan mau tao boi `npm run db:seed` */
const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'Quản trị', short: 'QT', email: 'admin@hrm.local', password: 'Admin@123', tone: 'bg-[#6366f1]' },
  { role: 'Nhân sự', short: 'NS', email: 'hr@hrm.local', password: 'Hrm@12345', tone: 'bg-[#ec4899]' },
  { role: 'Kế toán', short: 'KT', email: 'ketoan@hrm.local', password: 'Hrm@12345', tone: 'bg-[#f59e0b]' },
  { role: 'Quản lý', short: 'QL', email: 'quanly@hrm.local', password: 'Hrm@12345', tone: 'bg-[#10b981]' },
  { role: 'Nhân viên', short: 'NV', email: 'nhanvien@hrm.local', password: 'Hrm@12345', tone: 'bg-[#0ea5e9]' },
];

const SUBMIT_CLASS =
  'flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:bg-brand-700 focus-visible:ring-4 focus-visible:ring-brand-100 focus-visible:outline-none active:scale-[0.99] disabled:opacity-60';
const FIELD_CLASS = 'input h-11 pl-10';
const ERROR_CLASS = 'rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700';

const ICON = {
  mail: 'M4 6h16v12H4z M4 7l8 6 8-6',
  lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff:
    'M3 3l18 18 M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1 M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6 M9.9 9.9a3 3 0 0 0 4.2 4.2',
  shield: 'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z M9 12l2 2 4-4',
} as const;

function Svg({ d, className }: { d: string; className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function FieldIcon({ d }: { d: string }) {
  return <Svg d={d} className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />;
}

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />;
}

export function LoginForm({ next, showDemoAccounts = false }: { next: string; showDemoAccounts?: boolean }) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      <form onSubmit={onSubmitCode} className="space-y-5" data-tour="login-2fa">
        {error && (
          <div role="alert" className={ERROR_CLASS}>
            {error}
          </div>
        )}
        <div className="flex gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm text-brand-700">
          <Svg d={ICON.shield} className="h-5 w-5 shrink-0" />
          <p>Tài khoản đã bật xác thực 2 bước. Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…) và nhập mã 6 số.</p>
        </div>
        <div>
          <label className="label" htmlFor="code">
            Mã xác thực
          </label>
          <input
            id="code"
            className="input h-12 text-center font-mono text-xl tracking-[0.4em]"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            required
            autoFocus
          />
          <p className="mt-1.5 text-xs text-slate-500">Mất điện thoại? Nhập một mã khôi phục (dạng xxxx-xxxx).</p>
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
    <div className="space-y-7">
      <form onSubmit={onSubmitPassword} className="space-y-5" data-tour="login-form">
        {error && (
          <div role="alert" className={ERROR_CLASS}>
            {error}
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <div className="relative">
            <FieldIcon d={ICON.mail} />
            <input
              id="email"
              type="email"
              className={FIELD_CLASS}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              placeholder="ban@congty.vn"
              required
              autoFocus
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700" htmlFor="password">
              Mật khẩu
            </label>
            <Link href="/forgot-password" className="text-xs font-medium text-brand-700 hover:underline">
              Quên mật khẩu?
            </Link>
          </div>
          <div className="relative">
            <FieldIcon d={ICON.lock} />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              className={`${FIELD_CLASS} pr-11`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              <Svg d={showPassword ? ICON.eyeOff : ICON.eye} className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
        <button type="submit" disabled={loading} className={SUBMIT_CLASS}>
          {loading && <Spinner />}
          {navigating ? 'Đang chuyển trang...' : submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>

      {showDemoAccounts && (
        <div className="rounded-xl border border-dashed border-slate-300 p-4">
          <p className="text-xs font-medium text-slate-500">Tài khoản trải nghiệm: chọn vai trò để đăng nhập nhanh</p>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {DEMO_ACCOUNTS.map((a) => {
              const active = email === a.email;
              return (
                <button
                  key={a.email}
                  type="button"
                  title={a.email}
                  aria-pressed={active}
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(a.password);
                    setError(null);
                  }}
                  className={`flex flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-[11px] font-medium whitespace-nowrap transition ${
                    active ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-500' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold text-white ${a.tone}`}>{a.short}</span>
                  {a.role}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
