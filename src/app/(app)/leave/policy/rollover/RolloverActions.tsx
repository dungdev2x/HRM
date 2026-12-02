'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { Button } from '@/components/ui/Button';
import { apiRequest } from '@/lib/client-api';
import { formatDays } from '@/lib/leave-policy/engine';

export interface RolloverActionsProps {
  leaveTypeId: number;
  fromYear: number;
  employees: number;
  totalCarry: number;
  totalForfeited: number;
  expiresOn: string | null;
  alreadyDone: boolean;
}

function vi(date: string | null): string {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Nut thao tac tren trang ket chuyen: ket chuyen, tinh lai, xu ly het han */
export function RolloverActions({ leaveTypeId, fromYear, employees, totalCarry, totalForfeited, expiresOn, alreadyDone }: RolloverActionsProps) {
  const router = useRouter();
  const { confirm, toast } = useFeedback();
  const [busy, setBusy] = useState<string | null>(null);

  async function call(key: string, url: string, body?: unknown): Promise<void> {
    setBusy(key);
    const res = await apiRequest(url, 'POST', body);
    setBusy(null);
    if (!res.success) {
      toast(res.error, 'error');
      return;
    }
    toast(res.message ?? 'Đã thực hiện', 'success');
    router.refresh();
  }

  async function rollover(): Promise<void> {
    const ok = await confirm({
      title: `Kết chuyển phép năm ${fromYear} sang ${fromYear + 1}`,
      tone: 'warning',
      confirmLabel: 'Thực hiện kết chuyển',
      description: (
        <div className="space-y-2">
          <p>
            Chốt quỹ phép năm {fromYear} cho <strong>{employees}</strong> nhân viên và chuyển <strong>{formatDays(totalCarry)} ngày</strong> sang năm {fromYear + 1}
            {expiresOn ? `, hạn sử dụng đến ${vi(expiresOn)}` : ''}.
          </p>
          <p>{formatDays(totalForfeited)} ngày vượt mức tối đa sẽ không được chuyển.</p>
          <p className="text-slate-500">
            Thao tác có thể chạy lại an toàn: kết quả được tính lại từ số liệu hiện có, không cộng trùng và không thay đổi số ngày đã nghỉ.
            {alreadyDone ? ' Năm sau đã có dữ liệu kết chuyển; lần chạy này sẽ cập nhật theo số liệu mới nhất.' : ''}
          </p>
        </div>
      ),
    });
    if (ok) await call('rollover', '/api/leave-policies/rollover', { leave_type_id: leaveTypeId, year: fromYear });
  }

  async function recalc(year: number): Promise<void> {
    const ok = await confirm({
      title: `Tính lại quỹ phép năm ${year}`,
      tone: 'primary',
      confirmLabel: 'Tính lại',
      description: 'Cập nhật số ngày được hưởng theo chính sách hiện hành. Số ngày đã nghỉ, điều chỉnh thủ công và phép chuyển sang được giữ nguyên; quỹ phép âm sẽ được đánh dấu.',
    });
    if (ok) await call(`recalc-${year}`, '/api/leave-policies/recalculate', { leave_type_id: leaveTypeId, year });
  }

  async function expire(): Promise<void> {
    const ok = await confirm({
      title: 'Hủy phép tồn hết hạn',
      tone: 'warning',
      confirmLabel: 'Xử lý',
      description: 'Với mỗi quỹ phép đã qua hạn sử dụng phép chuyển sang, phần chưa được nghỉ trước hạn sẽ bị hủy. Ngày nghỉ trước hạn được trừ vào phép chuyển sang trước (nhập trước – dùng trước).',
    });
    if (ok) await call('expire', '/api/leave-policies/expire');
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" onClick={() => void recalc(fromYear)} disabled={!!busy}>
        {busy === `recalc-${fromYear}` ? 'Đang tính…' : `Tính lại năm ${fromYear}`}
      </Button>
      <Button type="button" variant="secondary" onClick={() => void expire()} disabled={!!busy}>
        {busy === 'expire' ? 'Đang xử lý…' : 'Hủy phép tồn hết hạn'}
      </Button>
      <Button type="button" onClick={() => void rollover()} disabled={!!busy || employees === 0}>
        {busy === 'rollover' ? 'Đang kết chuyển…' : `Kết chuyển sang ${fromYear + 1}`}
      </Button>
    </div>
  );
}
