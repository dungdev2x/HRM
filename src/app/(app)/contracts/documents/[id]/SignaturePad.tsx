'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { apiRequest } from '@/lib/client-api';

/** Khung ky ten (chuot / cam ung / but) + xac nhan ho ten -> POST /api/documents/:id/sign */
export function SignaturePad({ documentId, expectedName }: { documentId: number; expectedName: string }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    // Ve theo do phan giai thuc cua man hinh de net ky muot
    const ratio = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = rect.width * ratio;
    c.height = rect.height * ratio;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b2a6f';
  }, []);

  function point(e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onDown(e: PointerEvent<HTMLCanvasElement>): void {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = point(e);
  }

  function onMove(e: PointerEvent<HTMLCanvasElement>): void {
    if (!drawing.current || !last.current) return;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    setHasInk(true);
  }

  function onUp(): void {
    drawing.current = false;
    last.current = null;
  }

  function clear(): void {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  }

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!hasInk || !canvasRef.current) {
      setError('Vui lòng ký vào khung chữ ký');
      return;
    }
    setSaving(true);
    setError(null);
    const res = await apiRequest(`/api/documents/${documentId}/sign`, 'POST', {
      signature_image: canvasRef.current.toDataURL('image/png'),
      signer_name: name,
      agree,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.details?.signer_name?.[0] ?? res.error);
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" data-tour="signature-pad">
      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-sm font-medium text-slate-700">Chữ ký của bạn</span>
          <button type="button" onClick={clear} className="text-xs text-slate-500 hover:text-red-600">
            Ký lại
          </button>
        </div>
        <canvas
          ref={canvasRef}
          className="h-40 w-full touch-none rounded-md border-2 border-dashed border-slate-300 bg-white"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
          aria-label="Khung ký tên"
        />
      </div>
      <div>
        <label className="label" htmlFor="signer-name">
          Nhập họ tên để xác nhận
        </label>
        <input id="signer-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={expectedName} required />
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4" />
        Tôi đã đọc kỹ và đồng ý với toàn bộ nội dung văn bản trên.
      </label>
      <button type="submit" disabled={saving || !agree} className="w-full rounded-md bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
        {saving ? 'Đang ký...' : 'Ký văn bản'}
      </button>
      <p className="text-xs text-slate-500">
        Đây là chữ ký điện tử nội bộ của hệ thống (lưu ảnh chữ ký, thời điểm, địa chỉ IP và mã băm nội dung), không phải chữ ký số được chứng thực
        theo Luật Giao dịch điện tử.
      </p>
    </form>
  );
}
