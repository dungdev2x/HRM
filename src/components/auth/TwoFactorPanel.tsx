'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';
import type { TwoFactorSetup } from '@/types/security';

export interface TwoFactorPanelProps {
  enabled: boolean;
  recoveryCodesLeft: number;
  /** Sau khi bat xong: chuyen toi duong dan nay (trang bat buoc thiet lap) */
  afterEnableHref?: string;
}

type Stage = 'idle' | 'scan' | 'codes' | 'disable';

/** Bat / tat xac thuc 2 buoc (TOTP) */
export function TwoFactorPanel({ enabled, recoveryCodesLeft, afterEnableHref }: TwoFactorPanelProps) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('idle');
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [recovery, setRecovery] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function start(): Promise<void> {
    setLoading(true);
    setError(null);
    const res = await apiRequest<TwoFactorSetup>('/api/auth/2fa/setup', 'POST', {});
    setLoading(false);
    if (!res.success) return setError(res.error);
    setSetup(res.data);
    setCode('');
    setStage('scan');
  }

  async function confirm(e: FormEvent): Promise<void> {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiRequest<{ recovery_codes: string[] }>('/api/auth/2fa/enable', 'POST', { code });
    setLoading(false);
    if (!res.success) return setError(res.error);
    setRecovery(res.data.recovery_codes);
    setStage('codes');
  }

  async function disable(e: FormEvent): Promise<void> {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiRequest('/api/auth/2fa/disable', 'POST', { password, code });
    setLoading(false);
    if (!res.success) return setError(res.error);
    setStage('idle');
    setPassword('');
    setCode('');
    router.refresh();
  }

  function finish(): void {
    if (afterEnableHref) {
      router.replace(afterEnableHref);
      router.refresh();
      return;
    }
    setStage('idle');
    router.refresh();
  }

  function downloadCodes(): void {
    const blob = new Blob([`Mã khôi phục HRM (mỗi mã dùng 1 lần)\n\n${recovery.join('\n')}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hrm-ma-khoi-phuc.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  const errorBox = error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>;
  const primary = 'rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';
  const secondary = 'rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50';

  if (stage === 'scan' && setup) {
    return (
      <form onSubmit={confirm} className="space-y-4" data-tour="twofa-scan">
        {errorBox}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>Cài ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, Authy…).</li>
          <li>Quét mã QR bên dưới, hoặc nhập khóa thủ công.</li>
          <li>Nhập mã 6 số ứng dụng hiển thị để xác nhận.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr_data_url} alt="Mã QR thiết lập xác thực 2 bước" width={180} height={180} className="rounded border border-slate-200" />
          <div className="min-w-0 text-sm">
            <p className="text-xs text-slate-500">Khóa thủ công</p>
            <code className="block rounded bg-slate-100 px-2 py-1 font-mono text-xs break-all">{setup.secret}</code>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="totp-confirm">
              Mã xác thực
            </label>
            <input
              id="totp-confirm"
              className="input w-40 text-center font-mono tracking-widest"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              required
              autoFocus
            />
          </div>
          <button type="submit" disabled={loading} className={primary}>
            {loading ? 'Đang kiểm tra...' : 'Xác nhận & bật'}
          </button>
          <button type="button" onClick={() => setStage('idle')} className={secondary}>
            Hủy
          </button>
        </div>
      </form>
    );
  }

  if (stage === 'codes') {
    return (
      <div className="space-y-4" data-tour="twofa-recovery">
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Đã bật xác thực 2 bước. Hãy lưu các <strong>mã khôi phục</strong> dưới đây ở nơi an toàn — mỗi mã dùng được một lần khi bạn
          mất điện thoại. Mã chỉ hiển thị lần này.
        </div>
        <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
          {recovery.map((c) => (
            <li key={c} className="rounded bg-slate-100 px-2 py-1 text-center">
              {c}
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button type="button" onClick={downloadCodes} className={secondary}>
            Tải file mã
          </button>
          <button type="button" onClick={finish} className={primary}>
            Tôi đã lưu mã
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'disable') {
    return (
      <form onSubmit={disable} className="space-y-3">
        {errorBox}
        <div>
          <label className="label" htmlFor="twofa-password">
            Mật khẩu
          </label>
          <input id="twofa-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="twofa-code">
            Mã xác thực hoặc mã khôi phục
          </label>
          <input id="twofa-code" className="input font-mono" value={code} onChange={(e) => setCode(e.target.value)} required />
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={loading} className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
            {loading ? 'Đang xử lý...' : 'Tắt xác thực 2 bước'}
          </button>
          <button type="button" onClick={() => setStage('idle')} className={secondary}>
            Hủy
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3" data-tour="twofa-status">
      {errorBox}
      {enabled ? (
        <>
          <p className="text-sm text-slate-600">
            <span className="mr-2 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
              Đang bật
            </span>
            Còn {recoveryCodesLeft} mã khôi phục chưa dùng.
          </p>
          <button type="button" onClick={() => setStage('disable')} className={secondary}>
            Tắt xác thực 2 bước
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            Bảo vệ tài khoản bằng mã 6 số từ điện thoại mỗi khi đăng nhập, ngay cả khi lộ mật khẩu.
          </p>
          <button type="button" onClick={start} disabled={loading} className={primary}>
            {loading ? 'Đang tạo mã...' : 'Bật xác thực 2 bước'}
          </button>
        </>
      )}
    </div>
  );
}
