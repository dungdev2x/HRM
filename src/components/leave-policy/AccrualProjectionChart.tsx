'use client';

import { useState } from 'react';
import { ColumnChart } from '@/components/charts/ColumnChart';
import { LineChart } from '@/components/charts/LineChart';
import type { MonthDetail } from '@/lib/leave-policy/types';

type View = 'cumulative' | 'monthly';

/** Du phong phep 12 thang: luy ke (duong) hoac phat sinh tung thang (cot) */
export function AccrualProjectionChart({ months, year }: { months: MonthDetail[]; year: number }) {
  const [view, setView] = useState<View>('cumulative');
  const categories = months.map((m) => m.label);
  const titles = months.map((m) => `Tháng ${m.month}/${year}`);
  const hasCarry = months.some((m) => m.carryAvailable > 0);

  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Kiểu biểu đồ">
        {(
          [
            ['cumulative', 'Lũy kế'],
            ['monthly', 'Phát sinh từng tháng'],
          ] as [View, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setView(key)}
            aria-pressed={view === key}
            className={`rounded-md px-3 py-1 text-sm font-medium ${view === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'cumulative' ? (
        <LineChart
          categories={categories}
          tooltipTitles={titles}
          valueFormat="decimal"
          area={!hasCarry}
          series={[
            { name: 'Phép năm đã tích lũy', values: months.map((m) => m.accrued) },
            ...(hasCarry ? [{ name: 'Tổng có thể dùng (gồm phép chuyển sang)', values: months.map((m) => m.totalAvailable) }] : []),
          ]}
        />
      ) : (
        <ColumnChart
          categories={categories}
          tooltipTitles={titles}
          valueFormat="decimal"
          series={[{ name: 'Phép phát sinh trong tháng (ngày)', values: months.map((m) => Math.round(m.credit * 100) / 100) }]}
        />
      )}
    </div>
  );
}
