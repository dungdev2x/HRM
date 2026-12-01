export interface BarDatum {
  label: string;
  value: number;
}

export interface BarListProps {
  data: BarDatum[];
  /** Ham dinh dang gia tri hien thi */
  format?: (v: number) => string;
  /** Ten dai luong (dung trong tooltip) */
  unit?: string;
  emptyText?: string;
}

/**
 * Bieu do thanh ngang 1 chuoi (do lon), dung 1 sac do thuong hieu.
 * Gia tri hien thi bang mau chu, tooltip khi hover qua thuoc tinh title.
 */
export function BarList({ data, format = (v) => String(v), unit = '', emptyText = 'Chưa có dữ liệu' }: BarListProps) {
  if (data.length === 0) return <p className="py-6 text-center text-sm text-slate-400">{emptyText}</p>;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-2.5" role="list">
      {data.map((d) => {
        const pct = (d.value / max) * 100;
        return (
          <li key={d.label} className="group" title={`${d.label}: ${format(d.value)}${unit ? ` ${unit}` : ''}`}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-slate-600">{d.label}</span>
              <span className="font-medium text-slate-800 tabular-nums">{format(d.value)}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full bg-brand-500 transition-opacity group-hover:opacity-80"
                style={{ width: `${Math.max(pct, d.value > 0 ? 2 : 0)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
