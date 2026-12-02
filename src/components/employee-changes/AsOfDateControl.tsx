'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { DatePicker } from '@/components/ui/DatePicker';
import { formatDate } from '@/lib/format';

export interface AsOfDateControlProps {
  /** Ngay dang xem (YYYY-MM-DD) hoac null = hom nay */
  value: string | null;
  today: string;
  /** Ten tham so tren URL */
  param?: string;
  /** Pham vi thanh truot tinh theo thang so voi hom nay */
  monthsBack?: number;
  monthsForward?: number;
  /** Hien thanh truot (so do to chuc) */
  slider?: boolean;
}

/** Cong / tru so thang, giu ngay trong thang neu hop le (31/03 - 1 thang -> 28/02) */
function shiftMonths(date: string, months: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + months;
  const d = Number(date.slice(8, 10));
  const target = new Date(Date.UTC(y, m, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

function monthOffset(today: string, date: string): number {
  return (Number(date.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + (Number(date.slice(5, 7)) - Number(today.slice(5, 7)));
}

/**
 * Chon "Xem tai ngay": o chon ngay + (tuy chon) thanh truot theo thang + nut ve hom nay.
 * Ghi ngay vao tham so URL (?as_of=YYYY-MM-DD) de trang server dung lai du lieu tai ngay do.
 */
export function AsOfDateControl({ value, today, param = 'as_of', monthsBack = 36, monthsForward = 12, slider = false }: AsOfDateControlProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [date, setDate] = useState(value ?? today);

  function navigate(next: string | null): void {
    const sp = new URLSearchParams(window.location.search);
    if (next && next !== today) sp.set(param, next);
    else sp.delete(param);
    const qs = sp.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  const offset = Math.max(-monthsBack, Math.min(monthsForward, monthOffset(today, date)));
  const tag = date < today ? 'Quá khứ' : date > today ? 'Dự kiến' : 'Hiện tại';
  const tagClass = date < today ? 'bg-slate-100 text-slate-700' : date > today ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700';

  return (
    <div className={`flex flex-wrap items-center gap-2 ${pending ? 'opacity-70' : ''}`} aria-busy={pending}>
      <span className="text-sm font-medium text-slate-600">Xem tại ngày</span>
      <div className="w-40">
        <DatePicker
          value={date}
          onChange={(v) => {
            const next = v || today;
            setDate(next);
            navigate(next);
          }}
        />
      </div>
      {slider && (
        <input
          type="range"
          aria-label="Kéo để chọn tháng"
          className="w-40 accent-brand-600 sm:w-56"
          min={-monthsBack}
          max={monthsForward}
          step={1}
          value={offset}
          onChange={(e) => setDate(shiftMonths(today, Number(e.target.value)))}
          onPointerUp={() => navigate(date)}
          onKeyUp={() => navigate(date)}
        />
      )}
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tagClass}`}>
        {tag}
        {date !== today && ` · ${formatDate(date)}`}
      </span>
      {date !== today && (
        <button
          type="button"
          className="text-sm text-brand-700 hover:underline"
          onClick={() => {
            setDate(today);
            navigate(null);
          }}
        >
          Về hôm nay
        </button>
      )}
    </div>
  );
}
