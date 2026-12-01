import { formatCurrency } from '@/lib/format';

export interface MonthlyBarDatum {
  /** Nhan truc X, vd 'T1' */
  label: string;
  income: number;
  expense: number;
}

/** Bieu do cot thu/chi theo thang ve bang SVG thuan (khong dung thu vien) */
export function MonthlyBars({ data }: { data: MonthlyBarDatum[] }) {
  const width = 720;
  const height = 240;
  const padLeft = 8;
  const padBottom = 24;
  const chartH = height - padBottom - 8;
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const groupW = (width - padLeft) / Math.max(1, data.length);
  const barW = Math.min(18, groupW / 3);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-60 w-full" role="img" aria-label="Biểu đồ thu chi theo tháng">
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <line key={r} x1={padLeft} x2={width} y1={8 + chartH * (1 - r)} y2={8 + chartH * (1 - r)} stroke="#e2e8f0" strokeDasharray="3 3" />
        ))}
        {data.map((d, i) => {
          const x = padLeft + i * groupW + groupW / 2;
          const hi = (d.income / max) * chartH;
          const he = (d.expense / max) * chartH;
          return (
            <g key={d.label}>
              <rect x={x - barW - 1} y={8 + chartH - hi} width={barW} height={hi} rx={2} fill="#10b981">
                <title>{`${d.label} - Thu: ${formatCurrency(d.income)}`}</title>
              </rect>
              <rect x={x + 1} y={8 + chartH - he} width={barW} height={he} rx={2} fill="#ef4444">
                <title>{`${d.label} - Chi: ${formatCurrency(d.expense)}`}</title>
              </rect>
              <text x={x} y={height - 6} textAnchor="middle" fontSize="11" fill="#64748b">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Thu
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500" /> Chi
        </span>
        <span>Cao nhất: {formatCurrency(max)}</span>
      </div>
    </div>
  );
}

/** Danh sach thanh ngang ty le (breakdown) */
export function BreakdownBars({ items, tone = 'red' }: { items: { label: string; value: number }[]; tone?: 'red' | 'green' | 'blue' }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const color = { red: 'bg-red-400', green: 'bg-emerald-400', blue: 'bg-brand-500' }[tone];
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-400">Chưa có dữ liệu</p>;
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-slate-700">{it.label}</span>
            <span className="font-medium text-slate-900">{formatCurrency(it.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full ${color}`} style={{ width: `${(it.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
