'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { formatCurrency, formatNumber } from '@/lib/format';
import type { SelectOption } from '@/types';
import { FORMULA_COMPONENT_KIND_LABELS, type FormulaPreviewResult } from '@/types/payroll-formula';
import { KIND_TONES } from './kind-tones';

const fmt = (v: number): string => (Number.isInteger(v) ? formatNumber(v) : v.toLocaleString('vi-VN', { maximumFractionDigits: 4 }));

function Delta({ label, before, after }: { label: string; before: number; after: number }) {
  const diff = after - before;
  return (
    <div className="rounded-lg border border-slate-200 px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-slate-900">{formatCurrency(after)}</p>
      <p className={`text-xs ${diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : 'text-slate-400'}`}>
        {diff === 0 ? 'Không đổi so với khi chưa áp công thức' : `${diff > 0 ? '+' : ''}${formatCurrency(diff)} so với khi chưa áp công thức`}
      </p>
    </div>
  );
}

/** Chay thu: chon ky luong + nhan vien -> bang tinh tung buoc (khong ghi du lieu) */
export function PreviewPanel({ versionId, periods, employees }: { versionId: number; periods: SelectOption[]; employees: SelectOption[] }) {
  const [periodId, setPeriodId] = useState(periods[0] ? String(periods[0].value) : '');
  const [employeeId, setEmployeeId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FormulaPreviewResult | null>(null);
  const [showVars, setShowVars] = useState(false);

  async function run(): Promise<void> {
    setLoading(true);
    setError(null);
    const res = await apiRequest<FormulaPreviewResult>('/api/payroll/formulas/preview', 'POST', {
      version_id: versionId,
      period_id: Number(periodId),
      employee_id: Number(employeeId),
    });
    setLoading(false);
    if (res.success) setResult(res.data);
    else {
      setResult(null);
      setError(res.error);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500">
        Tính thử toàn bộ công thức của phiên bản đang chọn với dữ liệu thật của một nhân viên trong một kỳ lương. Chạy thử không ghi lại bất kỳ dữ liệu nào.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-60">
          <label className="label">Kỳ lương</label>
          <SelectField options={periods} value={periodId} onChange={setPeriodId} placeholder="Chọn kỳ lương" clearable={false} />
        </div>
        <div className="w-full sm:w-80">
          <label className="label">Nhân viên</label>
          <SelectField options={employees} value={employeeId} onChange={setEmployeeId} placeholder="Chọn nhân viên" searchable />
        </div>
        <button type="button" className={buttonClass('primary', 'md')} disabled={!periodId || !employeeId || loading} onClick={() => void run()}>
          {loading ? 'Đang tính...' : 'Chạy thử'}
        </button>
      </div>
      {periods.length === 0 && <p className="text-sm text-amber-700">Chưa có kỳ lương nào. Hãy tạo kỳ lương trước khi chạy thử.</p>}
      {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</div>}

      {result && (
        <div className="space-y-5">
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-800">{result.employee.name}</span> ({result.employee.code}) · {result.period.name} · phiên bản{' '}
            <span className="font-medium text-slate-800">{result.version?.name}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Delta label="Tổng thu nhập" before={result.totals.gross_before} after={result.totals.gross_after} />
            <Delta label="Thuế TNCN" before={result.totals.pit_before} after={result.totals.pit_after} />
            <Delta label="Thực lĩnh" before={result.totals.net_before} after={result.totals.net_after} />
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Các bước tính theo thứ tự phụ thuộc</h3>
            {result.steps.length === 0 ? (
              <p className="text-sm text-slate-500">Phiên bản không có thành phần nào đang sử dụng.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th className="w-12 text-center">Bước</th>
                      <th>Thành phần</th>
                      <th>Công thức</th>
                      <th>Giá trị đầu vào</th>
                      <th className="text-right">Kết quả</th>
                      <th className="text-right">Áp vào phiếu lương</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.steps.map((s, i) => (
                      <tr key={s.code} className={s.error ? 'bg-red-50/50' : ''}>
                        <td className="text-center text-sm font-semibold text-slate-500">{s.error && s.value === null && !Object.keys(s.inputs).length ? '—' : i + 1}</td>
                        <td>
                          <div className="font-mono text-xs font-semibold text-slate-800">{s.code}</div>
                          <div className="text-xs text-slate-600">{s.name}</div>
                          <div className="mt-1">
                            <Badge tone={KIND_TONES[s.kind]}>{FORMULA_COMPONENT_KIND_LABELS[s.kind]}</Badge>
                          </div>
                        </td>
                        <td className="max-w-xs">
                          <code className="font-mono text-xs break-all whitespace-pre-wrap text-slate-700">{s.formula}</code>
                        </td>
                        <td className="text-xs">
                          {Object.entries(s.inputs).map(([k, v]) => (
                            <div key={k} className="whitespace-nowrap">
                              <span className="font-mono text-slate-500">{k}</span> = <span className="font-medium text-slate-800">{fmt(v)}</span>
                            </div>
                          ))}
                        </td>
                        <td className="text-right font-mono text-sm">
                          {s.error ? <span className="text-xs text-red-600">{s.error.message}</span> : s.value === null ? '—' : fmt(s.value)}
                        </td>
                        <td className="text-right text-sm font-semibold">
                          {s.amount === null ? '—' : s.kind === 'info' ? <span className="font-normal text-slate-400">Không áp dụng</span> : formatCurrency(s.kind === 'deduction' ? -s.amount : s.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setShowVars((v) => !v)} aria-expanded={showVars}>
              {showVars ? 'Ẩn' : 'Xem'} giá trị toàn bộ biến có sẵn ({result.variables.length})
            </button>
            {showVars && (
              <div className="mt-2 grid gap-x-6 gap-y-1 rounded-lg border border-slate-200 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {result.variables.map((v) => (
                  <div key={v.code} className="flex justify-between gap-2 border-b border-slate-100 py-1">
                    <span>
                      <span className="font-mono text-slate-700">{v.code}</span> <span className="text-slate-400">{v.label}</span>
                    </span>
                    <span className="font-medium text-slate-800">{fmt(v.value)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
