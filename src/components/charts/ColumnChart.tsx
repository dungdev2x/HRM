'use client';

import { useState } from 'react';
import { ChartEmpty, ChartLegend, ChartTooltip } from './parts';
import { CHART_INK, formatCompact, niceScale, seriesColor, formatValue, type ValueFormat } from './theme';
import { useChartWidth } from './useChartWidth';

export interface ChartSeries {
  name: string;
  values: number[];
  /** Mac dinh theo thu tu chuoi trong bang mau */
  color?: string;
}

export interface ColumnChartProps {
  categories: string[];
  series: ChartSeries[];
  height?: number;
  /** Dinh dang gia tri hien thi */
  valueFormat?: ValueFormat;
  /** Nhan day du cua tung cot trong tooltip (mac dinh = categories) */
  tooltipTitles?: string[];
}

const M = { top: 8, right: 8, bottom: 26, left: 44 };

/** Duong dan hinh chu nhat bo tron 2 goc tren (dau du lieu), day neo vao truc */
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

/** Bieu do cot don / cot nhom (nhieu chuoi cung don vi) */
export function ColumnChart({ categories, series, height = 220, valueFormat = 'number', tooltipTitles }: ColumnChartProps) {
  const format = (v: number): string => formatValue(v, valueFormat);
  const [ref, width] = useChartWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const colors = series.map((s, i) => s.color ?? seriesColor(i));
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  if (categories.length === 0 || series.length === 0) return <ChartEmpty height={height} />;

  const { max: yMax, ticks } = niceScale(max, 4, valueFormat === 'number' && series.every((s) => s.values.every((v) => Number.isInteger(v))));
  const plotW = width - M.left - M.right;
  const plotH = height - M.top - M.bottom;
  const band = plotW / categories.length;
  const groupW = Math.min(band * 0.72, 40 * series.length + 2 * (series.length - 1));
  const gap = series.length > 1 ? 2 : 0;
  const barW = (groupW - gap * (series.length - 1)) / series.length;
  const y = (v: number): number => M.top + plotH - (v / yMax) * plotH;
  const labelEvery = Math.ceil((categories.length * 34) / plotW);

  return (
    <div ref={ref} className="relative w-full">
      <ChartLegend items={series.map((s, i) => ({ label: s.name, color: colors[i] }))} />
      <svg width={width} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? CHART_INK.axis : CHART_INK.grid} strokeWidth={1} />
            <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={CHART_INK.secondary} className="tabular-nums">
              {formatCompact(t)}
            </text>
          </g>
        ))}
        {categories.map((c, i) => {
          const x0 = M.left + band * i + (band - groupW) / 2;
          const dim = hover !== null && hover !== i;
          return (
            <g key={`${c}-${i}`} opacity={dim ? 0.4 : 1}>
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                const h = Math.max(0, (v / yMax) * plotH);
                return v > 0 ? (
                  <path key={s.name} d={roundedTop(x0 + si * (barW + gap), y(v), barW, h, 4)} fill={colors[si]} />
                ) : null;
              })}
              {i % labelEvery === 0 && (
                <text x={M.left + band * i + band / 2} y={height - 8} textAnchor="middle" fontSize={11} fill={CHART_INK.secondary}>
                  {c.length > 14 ? `${c.slice(0, 13)}…` : c}
                </text>
              )}
              {/* Vung bat hover lon hon cot */}
              <rect
                x={M.left + band * i}
                y={M.top}
                width={band}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                tabIndex={0}
                aria-label={`${tooltipTitles?.[i] ?? c}: ${series.map((s) => `${s.name} ${format(s.values[i] ?? 0)}`).join(', ')}`}
              />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <ChartTooltip
          x={M.left + band * hover + band / 2}
          y={y(Math.max(...series.map((s) => s.values[hover] ?? 0))) + 24}
          containerWidth={width}
          title={tooltipTitles?.[hover] ?? categories[hover]}
          rows={series.map((s, si) => ({ label: s.name, value: format(s.values[hover] ?? 0), color: colors[si] }))}
        />
      )}
    </div>
  );
}
