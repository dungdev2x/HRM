'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { apiRequest } from '@/lib/client-api';

export interface ServiceAdjustmentItem {
  id: number;
  months: number;
  reason: string;
  created_at: string;
  created_by_name: string | null;
}

/** Dieu chinh tham nien (vd cong nhan thoi gian cong tac truoc, tru thoi gian gian doan) */
export function ServiceAdjustments({ employeeId, items }: { employeeId: number; items: ServiceAdjustmentItem[] }) {
  const router = useRouter();
  const { confirm, toast } = useFeedback();
  const [months, setMonths] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const total = items.reduce((s, i) => s + i.months, 0);

  async function add(): Promise<void> {
    setBusy(true);
    const res = await apiRequest('/api/leave-policies/service-adjustments', 'POST', { employee_id: employeeId, months, reason });
    setBusy(false);
    if (!res.success) {
      setError(Object.values(res.details ?? {})[0]?.[0] ?? res.error);
      return;
    }
    setError(null);
    setMonths('');
    setReason('');
    toast(res.message ?? 'Đã lưu', 'success');
    router.refresh();
  }

  async function remove(item: ServiceAdjustmentItem): Promise<void> {
    const ok = await confirm({
      title: 'Xóa điều chỉnh thâm niên',
      description: `Xóa điều chỉnh ${item.months > 0 ? '+' : ''}${item.months} tháng (“${item.reason}”)? Số ngày phép sẽ thay đổi ở lần tính lại tiếp theo.`,
      confirmLabel: 'Xóa',
      tone: 'danger',
    });
    if (!ok) return;
    const res = await apiRequest(`/api/leave-policies/service-adjustments/${item.id}`, 'DELETE');
    if (!res.success) {
      toast(res.error, 'error');
      return;
    }
    toast(res.message ?? 'Đã xóa', 'success');
    router.refresh();
  }

  return (
    <Card title="Điều chỉnh thâm niên">
      <p className="mb-4 text-sm text-slate-500">
        Cộng thời gian công tác được công nhận (ví dụ khoản 3 Điều 66 NĐ 145/2020 với khu vực nhà nước) hoặc trừ thời gian gián đoạn. Tổng hiện tại:{' '}
        <strong className="text-slate-800">
          {total > 0 ? '+' : ''}
          {total} tháng
        </strong>
        .
      </p>
      {items.length > 0 && (
        <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>
                <strong className={i.months < 0 ? 'text-red-600' : 'text-emerald-700'}>
                  {i.months > 0 ? '+' : ''}
                  {i.months} tháng
                </strong>{' '}
                · {i.reason}
                <span className="ml-1 text-xs text-slate-400">
                  ({i.created_by_name ?? 'Hệ thống'}, {i.created_at.slice(8, 10)}/{i.created_at.slice(5, 7)}/{i.created_at.slice(0, 4)})
                </span>
              </span>
              <Button type="button" size="sm" variant="ghost" onClick={() => void remove(i)}>
                Xóa
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-32">
          <label className="label">Số tháng (±)</label>
          <input type="number" className="input" value={months} onChange={(e) => setMonths(e.target.value)} placeholder="VD: 24" />
        </div>
        <div className="min-w-56 flex-1">
          <label className="label">Lý do</label>
          <input className="input" value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder="Căn cứ quyết định, hợp đồng…" />
        </div>
        <Button type="button" onClick={() => void add()} disabled={busy || !months || !reason.trim()}>
          Thêm điều chỉnh
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </Card>
  );
}
