'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { FEEDBACK_CATEGORIES, FEEDBACK_CATEGORY_LABELS, type FeedbackCategory } from '@/types/engagement';

const CATEGORY_OPTIONS = FEEDBACK_CATEGORIES.map((c) => ({ value: c, label: FEEDBACK_CATEGORY_LABELS[c] }));

/** "ABCDEFGHJKLM" -> "ABCD-EFGH-JKLM" */
const pretty = (code: string): string => code.match(/.{1,4}/g)?.join('-') ?? code;

/** Form gui gop y an danh; hien ma tra cuu dung 1 lan sau khi gui */
export function FeedbackForm({ departments }: { departments: { value: string; label: string }[] }) {
  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [department, setDepartment] = useState('');
  const [content, setContent] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSending(true);
    const res = await apiRequest<{ tracking_code: string }>('/api/feedback', 'POST', {
      category,
      content,
      department_id: department || null,
    });
    setSending(false);
    if (!res.success) {
      setError(res.details ? Object.values(res.details).flat().join('; ') : res.error);
      return;
    }
    setCode(res.data.tracking_code);
    setContent('');
  }

  if (code) {
    return (
      <div className="space-y-3 text-sm" role="status">
        <p className="font-medium text-emerald-700">✓ Đã gửi góp ý ẩn danh.</p>
        <p className="text-slate-600">Mã tra cứu của bạn. Mã chỉ hiện một lần, vui lòng lưu lại:</p>
        <p className="rounded-md border-2 border-dashed border-brand-300 bg-brand-50 py-3 text-center font-mono text-xl font-bold tracking-widest text-brand-800">{pretty(code)}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(pretty(code));
              setCopied(true);
            }}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
          >
            {copied ? 'Đã sao chép' : 'Sao chép mã'}
          </button>
          <Link href={`/engagement/feedback?code=${code}`} className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50">
            Tra cứu ngay
          </Link>
          <button
            type="button"
            onClick={() => {
              setCode(null);
              setCopied(false);
            }}
            className="ml-auto text-brand-700 hover:underline"
          >
            Gửi góp ý khác
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" data-tour="feedback-form">
      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div>
        <label className="label">Loại góp ý</label>
        <SelectField options={CATEGORY_OPTIONS} value={category} onChange={(v) => setCategory(v as FeedbackCategory)} clearable={false} searchable={false} />
      </div>
      <div>
        <label className="label">Phòng ban liên quan (tùy chọn)</label>
        <SelectField options={departments} value={department} onChange={setDepartment} placeholder="Không chọn" />
      </div>
      <div>
        <label className="label" htmlFor="fb-content">
          Nội dung <span className="text-red-500">*</span>
        </label>
        <textarea id="fb-content" className="input" rows={5} required minLength={10} value={content} onChange={(e) => setContent(e.target.value)} />
      </div>
      <button type="submit" disabled={sending} className="w-full rounded-md bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
        {sending ? 'Đang gửi...' : 'Gửi ẩn danh'}
      </button>
    </form>
  );
}
