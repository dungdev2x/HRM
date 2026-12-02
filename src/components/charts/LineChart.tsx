'use client';

import { useState } from 'react';
import type { ChartSeries } from './ColumnChart';
import { ChartEmpty, ChartLegend, ChartTooltip } from './parts';
import { CHART_INK, formatCompact, formatValue, niceScale, seriesColor, type ValueFormat } from './theme';
import { useChartWidth } from './useChartWidth';

export interface LineChartProps {
  categories: string[];
  series: ChartSeries[];
  height?: number;
  /** Dinh dang gia tri hien thi */
  valueFormat?: ValueFormat;
  /** To nen duoi duong (chi khi 1 chuoi) */
  area?: boolean;
  /** Truc tung toi thieu (vd 100 cho ty le %) */
  yMaxHint?: number;
  tooltipTitles?: string[];
}

const M = { top: 10, right: 12, bottom: 26, left: 44 };

/** Bieu do duong (xu huong theo thoi gian), hover hien duong doc + tooltip */
export function LineChart({
  categories,
  series,
  height = 220,
  valueFormat = 'number',
  area = false,
  yMaxHint = 0,
  tooltipTitles,
}: LineChartProps) {
  const format = (v: number): string => formatValue(v, valueFormat);
  const [ref, width] = useChartWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  if (categories.length === 0 || series.length === 0) return <ChartEmpty height={height} />;

  const colors = series.map((s, i) => s.color ?? seriesColor(i));
  const { max: yMax, ticks } = niceScale(Math.max(yMaxHint, ...series.flatMap((s) => s.values)), 4, valueFormat === 'number' && series.every((s) => s.values.every((v) => Number.isInteger(v))));
  const plotW = width - M.left - M.right;
  const plotH = height - M.top - M.bottom;
  const step = categories.length > 1 ? plotW / (categories.length - 1) : 0;
  const x = (i: number): number => M.left + (categories.length > 1 ? step * i : plotW / 2);
  const y = (v: number): number => M.top + plotH - (v / yMax) * plotH;
  const labelEvery = Math.ceil((categories.length * 40) / plotW);

  return (
    <div ref={ref} className="relative w-full">
      <ChartLegend items={series.map((s, i) => ({ label: s.name, color: colors[i] }))} />
      <svg width={width} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? CHART_INK.axis : CHART_INK.grid} />
            <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={CHART_INK.secondary} className="tabular-nums">
              {formatCompact(t)}
            </text>
          </g>
        ))}
        {categories.map((c, i) =>
          i % labelEvery === 0 ? (
            <text key={`${c}-${i}`} x={x(i)} y={height - 8} textAnchor="middle" fontSize={11} fill={CHART_INK.secondary}>
              {c}
            </text>
          ) : null,
        )}
        {series.map((s, si) => {
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' L');
          return (
            <g key={s.name}>
              {area && series.length === 1 && (
                <path d={`M${x(0)},${y(0)} L${pts} L${x(s.values.length - 1)},${y(0)} Z`} fill={colors[si]} opacity={0.12} />
              )}
              <path d={`M${pts}`} fill="none" stroke={colors[si]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + plotH} stroke={CHART_INK.axis} strokeDasharray="3 3" />
            {series.map((s, si) => (
              <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4.5} fill={colors[si]} stroke={CHART_INK.surface} strokeWidth={2} />
            ))}
          </g>
        )}
        {categories.map((c, i) => (
          <rect
            key={`hit-${i}`}
            x={x(i) - (step || plotW) / 2}
            y={M.top}
            width={step || plotW}
            height={plotH}
            fill="transparent"
            tabIndex={0}
            aria-label={`${tooltipTitles?.[i] ?? c}: ${series.map((s) => `${s.name} ${format(s.values[i] ?? 0)}`).join(', ')}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
          />
        ))}
      </svg>
      {hover !== null && (
        <ChartTooltip
          x={x(hover)}
          y={y(Math.max(...series.map((s) => s.values[hover] ?? 0))) + 24}
          containerWidth={width}
          title={tooltipTitles?.[hover] ?? categories[hover]}
          rows={series.map((s, si) => ({ label: s.name, value: format(s.values[hover] ?? 0), color: colors[si] }))}
        />
      )}
    </div>
  );
}
