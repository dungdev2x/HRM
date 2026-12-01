'use client';

import type { ReactNode } from 'react';

export interface LegendItem {
  label: string;
  color: string;
}

/** Chu thich (bat buoc khi co >= 2 chuoi) - chu dung mau chu, o mau ben canh mang nhan dien */
export function ChartLegend({ items }: { items: LegendItem[] }) {
  if (items.length < 2) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

export interface TooltipRow {
  label: string;
  value: string;
  color?: string;
}

/** Tooltip noi tren bieu do, dinh vi theo toa do trong khung (px) */
export function ChartTooltip({ x, y, title, rows, containerWidth }: { x: number; y: number; title: ReactNode; rows: TooltipRow[]; containerWidth: number }) {
  // Lat sang trai neu gan mep phai
  const flip = x > containerWidth - 180;
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-10 min-w-36 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
      style={{ left: flip ? undefined : x + 12, right: flip ? containerWidth - x + 12 : undefined, top: Math.max(0, y - 10) }}
    >
      <p className="mb-1 font-semibold text-slate-800">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-4 text-slate-600">
          <span className="flex items-center gap-1.5">
            {r.color && <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="font-medium text-slate-900 tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export function ChartEmpty({ height = 160, text = 'Chưa có dữ liệu' }: { height?: number; text?: string }) {
  return (
    <div className="flex items-center justify-center text-sm text-slate-400" style={{ height }}>
      {text}
    </div>
  );
}
