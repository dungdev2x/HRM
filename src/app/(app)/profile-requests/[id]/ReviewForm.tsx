'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { apiRequest } from '@/lib/client-api';

export interface ReviewItem {
  key: string;
  label: string;
  before: string;
  after: string;
}

/** HR duyet de nghi: bo tick de chi duyet mot phan */
export function ReviewForm({ requestId, items }: { requestId: number; items: ReviewItem[] }) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(items.map((i) => i.key)));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggle(key: string): void {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function submit(decision: 'approved' | 'rejected'): Promise<void> {
    setError(null);
    if (decision === 'rejected' && !note.trim()) {
      setError('Vui lòng nhập lý do từ chối vào ô ghi chú');
      return;
    }
    if (decision === 'approved' && selected.size === 0) {
      setError('Chọn ít nhất một thay đổi để duyệt, hoặc bấm Từ chối');
      return;
    }
    const ok = await confirm(
      decision === 'approved'
        ? {
            title: 'Duyệt đề nghị cập nhật hồ sơ',
            description:
              selected.size < items.length
                ? `${selected.size}/${items.length} thay đổi được chọn sẽ được duyệt và cập nhật ngay vào hồ sơ nhân viên.`
                : 'Toàn bộ thay đổi sẽ được duyệt và cập nhật ngay vào hồ sơ nhân viên.',
            confirmLabel: 'Duyệt',
            tone: 'success',
          }
        : {
            title: 'Từ chối đề nghị cập nhật hồ sơ',
            description: 'Đề nghị sẽ bị từ chối và hồ sơ nhân viên giữ nguyên. Người gửi sẽ nhận được thông báo kết quả.',
            confirmLabel: 'Từ chối',
            tone: 'danger',
          },
    );
    if (!ok) return;
    setBusy(true);
    const res = await apiRequest(`/api/profile-requests/${requestId}/review`, 'POST', {
      decision,
      fields: [...selected],
      review_note: note.trim() || null,
    });
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="card" data-tour="profile-request-review">
      <header className="border-b border-slate-200 px-5 py-3">
        <h2 className="text-base font-semibold text-slate-800">Xét duyệt thay đổi</h2>
        <p className="text-xs text-slate-500">Bỏ tick những thay đổi không chấp nhận để duyệt một phần.</p>
      </header>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th className="w-10">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  className="h-4 w-4 rounded border-slate-300"
                  checked={selected.size === items.length}
                  onChange={(e) => setSelected(e.target.checked ? new Set(items.map((i) => i.key)) : new Set())}
                />
              </th>
              <th>Thông tin</th>
              <th>Hiện tại</th>
              <th>Đề nghị đổi thành</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((it) => (
              <tr key={it.key} className={selected.has(it.key) ? '' : 'opacity-50'}>
                <td>
                  <input type="checkbox" aria-label={it.label} className="h-4 w-4 rounded border-slate-300" checked={selected.has(it.key)} onChange={() => toggle(it.key)} />
                </td>
                <td className="font-medium">{it.label}</td>
                <td className="text-slate-500 line-through decoration-slate-300">{it.before}</td>
                <td className="font-medium text-emerald-700">{it.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 border-t border-slate-200 p-5">
        {error && <p className="text-sm text-red-600">{error}</p>}
        <textarea className="input" rows={2} placeholder="Ghi chú cho nhân viên (bắt buộc khi từ chối)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => submit('approved')}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {selected.size < items.length ? `Duyệt ${selected.size}/${items.length} thay đổi` : 'Duyệt tất cả'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => submit('rejected')}
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            Từ chối
          </button>
        </div>
      </div>
    </section>
  );
}
