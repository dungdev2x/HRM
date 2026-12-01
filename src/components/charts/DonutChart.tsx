'use client';

import { useState } from 'react';
import { ChartEmpty } from './parts';
import { CHART_INK, formatValue, seriesColor, type ValueFormat } from './theme';

export interface DonutDatum {
  label: string;
  value: number;
}

export interface DonutChartProps {
  data: DonutDatum[];
  /** Chu duoi so tong o giua */
  centerLabel?: string;
  /** Dinh dang gia tri hien thi */
  valueFormat?: ValueFormat;
  size?: number;
}

function arcPath(cx: number, cy: number, r: number, inner: number, start: number, end: number): string {
  const large = end - start > Math.PI ? 1 : 0;
  const p = (radius: number, a: number): string => `${cx + radius * Math.sin(a)},${cy - radius * Math.cos(a)}`;
  return `M${p(r, start)} A${r},${r} 0 ${large} 1 ${p(r, end)} L${p(inner, end)} A${inner},${inner} 0 ${large} 0 ${p(inner, start)} Z`;
}

/** Bieu do vanh khuyen (ti le thanh phan, it hang muc) kem chu thich co so lieu */
export function DonutChart({ data, centerLabel = 'Tổng', valueFormat = 'number', size = 168 }: DonutChartProps) {
  const format = (v: number): string => formatValue(v, valueFormat);
  const [hover, setHover] = useState<number | null>(null);
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <ChartEmpty height={size} />;

  const r = size / 2;
  const inner = r - 26;
  let angle = 0;
  const arcs = items.map((d, i) => {
    const sweep = (d.value / total) * Math.PI * 2;
    const start = angle;
    angle += sweep;
    // 1 hang muc duy nhat: ve gan tron vong de path hop le
    return { ...d, color: seriesColor(i), start, end: items.length === 1 ? start + Math.PI * 2 - 0.0001 : angle };
  });
  const focus = hover !== null ? arcs[hover] : null;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} role="img" aria-label={`${centerLabel}: ${format(total)}`} onMouseLeave={() => setHover(null)}>
        {arcs.map((a, i) => (
          <path
            key={a.label}
            d={arcPath(r, r, r - 1, inner, a.start, a.end)}
            fill={a.color}
            stroke={CHART_INK.surface}
            strokeWidth={2}
            opacity={hover !== null && hover !== i ? 0.4 : 1}
            onMouseEnter={() => setHover(i)}
            tabIndex={0}
            onFocus={() => setHover(i)}
            aria-label={`${a.label}: ${format(a.value)}`}
          />
        ))}
        <text x={r} y={r - 4} textAnchor="middle" fontSize={22} fontWeight={600} fill={CHART_INK.primary}>
          {focus ? format(focus.value) : format(total)}
        </text>
        <text x={r} y={r + 16} textAnchor="middle" fontSize={11} fill={CHART_INK.secondary}>
          {focus ? `${Math.round((focus.value / total) * 100)}% · ${focus.label}`.slice(0, 26) : centerLabel}
        </text>
      </svg>
      <ul className="min-w-40 flex-1 space-y-1.5 text-sm">
        {arcs.map((a, i) => (
          <li
            key={a.label}
            className={`flex cursor-default items-center gap-2 rounded px-1.5 py-0.5 ${hover === i ? 'bg-slate-50' : ''}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: a.color }} />
            <span className="flex-1 truncate text-slate-600">{a.label}</span>
            <span className="font-medium text-slate-900 tabular-nums">{format(a.value)}</span>
            <span className="w-10 text-right text-xs text-slate-500 tabular-nums">{Math.round((a.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
