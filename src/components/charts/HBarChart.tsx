'use client';

import { useState } from 'react';
import { ChartEmpty, ChartTooltip } from './parts';
import { CHART_INK, formatValue, seriesColor, type ValueFormat } from './theme';
import { useChartWidth } from './useChartWidth';

export interface HBarDatum {
  label: string;
  value: number;
}

export interface HBarChartProps {
  data: HBarDatum[];
  /** Dinh dang gia tri hien thi */
  valueFormat?: ValueFormat;
  /** Ten dai luong trong tooltip, vd "Nhân sự" */
  valueLabel?: string;
  color?: string;
  /** Gioi han so dong; phan con lai gop vao "Khác" */
  maxRows?: number;
}

const ROW_H = 30;
const BAR_H = 14;

/** Bieu do thanh ngang 1 chuoi - hop voi nhan dai (ten phong ban, loai nghi phep...) */
export function HBarChart({ data, valueFormat = 'number', valueLabel = 'Giá trị', color = seriesColor(0), maxRows = 10 }: HBarChartProps) {
  const format = (v: number): string => formatValue(v, valueFormat);
  const [ref, width] = useChartWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  if (data.length === 0) return <ChartEmpty />;

  let rows = [...data].sort((a, b) => b.value - a.value);
  if (rows.length > maxRows) {
    const rest = rows.slice(maxRows - 1).reduce((s, r) => s + r.value, 0);
    rows = [...rows.slice(0, maxRows - 1), { label: 'Khác', value: rest }];
  }
  const labelW = Math.min(170, Math.round(width * 0.36));
  const valueW = 64;
  const barMax = Math.max(1, width - labelW - valueW - 8);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const height = rows.length * ROW_H;

  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label={valueLabel} onMouseLeave={() => setHover(null)}>
        <line x1={labelW} x2={labelW} y1={0} y2={height} stroke={CHART_INK.axis} />
        {rows.map((r, i) => {
          const w = Math.max(r.value > 0 ? 3 : 0, (r.value / max) * barMax);
          const cy = i * ROW_H + ROW_H / 2;
          const dim = hover !== null && hover !== i;
          const label = r.label.length > 24 ? `${r.label.slice(0, 23)}…` : r.label;
          return (
            <g key={`${r.label}-${i}`} opacity={dim ? 0.45 : 1}>
              <text x={labelW - 8} y={cy} dy="0.32em" textAnchor="end" fontSize={12} fill={CHART_INK.secondary}>
                {label}
              </text>
              {w > 0 && (
                <path
                  d={`M${labelW},${cy - BAR_H / 2} H${labelW + w - 4} Q${labelW + w},${cy - BAR_H / 2} ${labelW + w},${cy - BAR_H / 2 + 4} V${cy + BAR_H / 2 - 4} Q${labelW + w},${cy + BAR_H / 2} ${labelW + w - 4},${cy + BAR_H / 2} H${labelW} Z`}
                  fill={color}
                />
              )}
              <text x={labelW + w + 6} y={cy} dy="0.32em" fontSize={12} fontWeight={500} fill={CHART_INK.primary} className="tabular-nums">
                {format(r.value)}
              </text>
              <rect
                x={0}
                y={i * ROW_H}
                width={width}
                height={ROW_H}
                fill="transparent"
                tabIndex={0}
                aria-label={`${r.label}: ${format(r.value)}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
              />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <ChartTooltip
          x={labelW + Math.min(barMax, (rows[hover].value / max) * barMax)}
          y={hover * ROW_H}
          containerWidth={width}
          title={rows[hover].label}
          rows={[{ label: valueLabel, value: format(rows[hover].value), color }]}
        />
      )}
    </div>
  );
}
