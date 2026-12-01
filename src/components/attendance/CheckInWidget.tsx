'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/client-api';
import { formatDate, formatMinutes, formatTime } from '@/lib/format';
import { ATTENDANCE_STATUS_LABELS, type AttendanceRecord, type TodayAttendance } from '@/types';

export interface CheckInWidgetProps {
  today: TodayAttendance;
}

function useClock(): string {
  const [now, setNow] = useState<string>('');
  useEffect(() => {
    const tick = () =>
      setNow(
        new Intl.DateTimeFormat('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(new Date()),
      );
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** The cham cong nhanh cho nhan vien (vao/ra ca) */
export function CheckInWidget({ today }: CheckInWidgetProps) {
  const router = useRouter();
  const clock = useClock();
  const [loading, setLoading] = useState<'in' | 'out' | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const record = today.record;
  const shift = today.shift;

  async function submit(kind: 'in' | 'out') {
    if (kind === 'out' && record?.check_out_at && !window.confirm('Bạn đã chấm công ra. Cập nhật lại giờ ra?')) return;
    setLoading(kind);
    setMessage(null);
    const res = await apiRequest<AttendanceRecord>(`/api/attendance/${kind === 'in' ? 'check-in' : 'check-out'}`, 'POST', {});
    setLoading(null);
    if (!res.success) {
      setMessage({ type: 'error', text: res.error });
      return;
    }
    setMessage({ type: 'ok', text: res.message ?? 'Thành công' });
    router.refresh();
  }

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Chấm công hôm nay · {formatDate(today.work_date)}</p>
          <p className="mt-1 font-mono text-3xl font-semibold text-slate-900 tabular-nums">{clock || '--:--:--'}</p>
          <p className="mt-1 text-sm text-slate-500">
            {shift ? (
              <>
                Ca: <strong className="text-slate-700">{shift.name}</strong> ({formatTime(shift.start_time)} – {formatTime(shift.end_time)})
              </>
            ) : (
              'Chưa được phân ca'
            )}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-6 text-center">
          <div>
            <p className="text-xs text-slate-500">Giờ vào</p>
            <p className="text-lg font-semibold text-slate-800">{formatTime(record?.check_in_at)}</p>
            {record && record.late_minutes > 0 && <p className="text-xs text-amber-600">Muộn {formatMinutes(record.late_minutes)}</p>}
          </div>
          <div>
            <p className="text-xs text-slate-500">Giờ ra</p>
            <p className="text-lg font-semibold text-slate-800">{formatTime(record?.check_out_at)}</p>
            {record && record.early_leave_minutes > 0 && (
              <p className="text-xs text-orange-600">Sớm {formatMinutes(record.early_leave_minutes)}</p>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={!today.can_check_in || loading !== null}
            onClick={() => submit('in')}
            className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading === 'in' ? 'Đang xử lý...' : 'Chấm công vào'}
          </button>
          <button
            type="button"
            disabled={!today.can_check_out || loading !== null}
            onClick={() => submit('out')}
            className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading === 'out' ? 'Đang xử lý...' : 'Chấm công ra'}
          </button>
        </div>
      </div>
      {record?.check_out_at && (
        <p className="mt-3 text-sm text-slate-600">
          Trạng thái: <strong>{ATTENDANCE_STATUS_LABELS[record.status]}</strong> · Thời gian làm: {formatMinutes(record.worked_minutes)} · Công:{' '}
          {record.work_day_value}
        </p>
      )}
      {message && (
        <p className={`mt-3 text-sm ${message.type === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</p>
      )}
    </div>
  );
}
