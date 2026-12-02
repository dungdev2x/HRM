'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { apiRequest } from '@/lib/client-api';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { PagerBar } from '@/components/ui/PagerBar';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PAGE_SIZE_STORAGE_KEY } from '@/lib/page-size';
import { RequestTypeBadge } from '@/components/approvals/RequestTypeBadge';
import { APPROVAL_REQUEST_TYPE_LABELS, type ApprovalInboxItem, type ApprovalRequestType } from '@/types/approval';

export interface InboxTableProps {
  items: ApprovalInboxItem[];
  /** Loai don duyet duoc ngay trong hop duyet (loai khac phai mo trang chi tiet) */
  decidableTypes: ApprovalRequestType[];
}

interface BulkResult {
  succeeded: number;
  finalized: number;
  failed: { request_type: ApprovalRequestType; request_id: number; error: string }[];
}

const keyOf = (i: Pick<ApprovalInboxItem, 'request_type' | 'request_id'>): string => `${i.request_type}:${i.request_id}`;

/** Bang Hop duyet: chon nhieu don de duyet / tu choi cung luc */
export function InboxTable({ items, decidableTypes }: InboxTableProps) {
  const router = useRouter();
  const { confirm, prompt } = useFeedback();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  useEffect(() => {
    const saved = Number(localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(saved)) setPageSize(saved);
  }, []);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectable = useMemo(() => items.filter((i) => decidableTypes.includes(i.request_type)), [items, decidableTypes]);
  const allSelected = selectable.length > 0 && selectable.every((i) => selected.has(keyOf(i)));

  function toggle(key: string): void {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
  }

  async function decide(targets: ApprovalInboxItem[], decision: 'approved' | 'rejected'): Promise<void> {
    if (targets.length === 0) return;
    let rejectReason: string | null = null;
    if (decision === 'rejected') {
      rejectReason = await prompt({
        title: targets.length > 1 ? `Từ chối ${targets.length} đơn` : 'Từ chối đơn',
        description: 'Người gửi sẽ nhận được thông báo kèm lý do từ chối. Thao tác này không thể hoàn tác.',
        label: 'Lý do từ chối',
        placeholder: 'Nhập lý do từ chối',
        required: true,
        tone: 'danger',
        confirmLabel: 'Từ chối',
      });
      if (rejectReason === null) return;
    } else if (
      targets.length > 1 &&
      !(await confirm({
        title: `Duyệt ${targets.length} đơn`,
        description: `${targets.length} đơn đã chọn sẽ được duyệt và chuyển sang bước tiếp theo (hoặc hoàn tất nếu là bước cuối).`,
        confirmLabel: 'Duyệt',
        tone: 'success',
      }))
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await apiRequest<BulkResult>('/api/approvals/decide', 'POST', {
      items: targets.map((t) => ({ request_type: t.request_type, request_id: t.request_id })),
      decision,
      reject_reason: rejectReason,
    });
    setBusy(false);
    if (!res.success) {
      setMessage({ type: 'error', text: res.error });
      return;
    }
    setMessage({ type: res.data.failed.length ? 'error' : 'ok', text: res.message ?? 'Đã xử lý' });
    setSelected(new Set());
    router.refresh();
  }

  if (items.length === 0) {
    return <p className="px-5 py-12 text-center text-sm text-slate-400">Không có đơn nào đang chờ bạn duyệt 🎉</p>;
  }

  const chosen = items.filter((i) => selected.has(keyOf(i)));
  return (
    <div data-tour="approvals-inbox-table">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3" data-tour="approvals-bulk-actions">
        <span className="mr-auto text-sm text-slate-600">
          Đã chọn <strong>{chosen.length}</strong>/{selectable.length} đơn
        </span>
        <button
          type="button"
          disabled={busy || chosen.length === 0}
          onClick={() => decide(chosen, 'approved')}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          Duyệt đã chọn
        </button>
        <button
          type="button"
          disabled={busy || chosen.length === 0}
          onClick={() => decide(chosen, 'rejected')}
          className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          Từ chối đã chọn
        </button>
      </div>
      {message && (
        <div className={`mx-5 mt-3 rounded-md px-3 py-2 text-sm ${message.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th className="w-10">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map(keyOf)))}
                  className="h-4 w-4 accent-brand-600"
                />
              </th>
              <th>Loại đơn</th>
              <th>Người gửi</th>
              <th>Nội dung</th>
              <th>Thời gian</th>
              <th className="text-right">Số tiền</th>
              <th>Bước</th>
              <th>Gửi lúc</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {pageItems.map((i) => {
              const key = keyOf(i);
              const decidable = decidableTypes.includes(i.request_type);
              return (
                <tr key={key} className={selected.has(key) ? 'bg-brand-50/40' : 'hover:bg-slate-50/70'}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${i.title}`}
                      disabled={!decidable}
                      checked={selected.has(key)}
                      onChange={() => toggle(key)}
                      className="h-4 w-4 accent-brand-600 disabled:opacity-30"
                    />
                  </td>
                  <td>
                    <RequestTypeBadge type={i.request_type} />
                    {i.delegated_from && <p className="mt-1 text-[11px] text-violet-700">Ủy quyền từ {i.delegated_from}</p>}
                  </td>
                  <td className="whitespace-nowrap">
                    <p className="font-medium text-slate-800">{i.employee_name}</p>
                    <p className="text-xs text-slate-500">
                      {i.employee_code}
                      {i.department_name ? ` · ${i.department_name}` : ''}
                    </p>
                  </td>
                  <td className="max-w-sm min-w-56">
                    <p className="text-slate-800">{i.title}</p>
                    <p className="truncate text-xs text-slate-500" title={i.summary}>
                      {i.summary}
                    </p>
                  </td>
                  <td className="text-xs whitespace-nowrap">
                    {i.start_date ? (i.end_date && i.end_date !== i.start_date ? `${formatDate(i.start_date)} → ${formatDate(i.end_date)}` : formatDate(i.start_date)) : '—'}
                  </td>
                  <td className="text-right whitespace-nowrap">{i.amount !== null ? formatCurrency(i.amount) : '—'}</td>
                  <td className="text-xs whitespace-nowrap">
                    <span className="font-medium text-amber-700">
                      Bước {i.current_step}/{i.total_steps}
                    </span>
                    <span className="block text-slate-500">{i.step_name}</span>
                  </td>
                  <td className="text-xs whitespace-nowrap text-slate-500">{formatDateTime(i.submitted_at)}</td>
                  <td className="text-right whitespace-nowrap">
                    <div className="flex justify-end gap-1">
                      {decidable && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decide([i], 'approved')}
                            className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            Duyệt
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decide([i], 'rejected')}
                            className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            Từ chối
                          </button>
                        </>
                      )}
                      <Link href={i.link} className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50">
                        Xem
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {items.length > PAGE_SIZE_OPTIONS[0] && (
        <PagerBar
          page={currentPage}
          pageSize={pageSize}
          total={items.length}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
            localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(n));
          }}
        />
      )}
    </div>
  );
}
