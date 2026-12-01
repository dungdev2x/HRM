'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import { formatCell, isNumericFormat } from '@/lib/export/format-cell';
import type { DatasetFilterMeta, DatasetFilterValues, DatasetMeta, ReportRunResult } from '@/types/report';

export interface ReportBuilderInitial {
  id: number;
  name: string;
  description: string | null;
  dataset_key: string;
  columns: string[];
  filters: DatasetFilterValues;
  sort_column: string | null;
  sort_direction: 'asc' | 'desc';
  is_shared: boolean;
}

export interface ReportBuilderProps {
  datasets: DatasetMeta[];
  initial?: ReportBuilderInitial;
  /** Nguoi dung co quyen chia se bao cao (reports:manage) */
  canShare: boolean;
}

function defaultColumns(ds: DatasetMeta | undefined): string[] {
  return ds ? ds.columns.filter((c) => c.defaultVisible).map((c) => c.key) : [];
}

/** Trinh tao bao cao: chon bo du lieu, cot, bo loc, sap xep; xem truoc va luu */
export function ReportBuilder({ datasets, initial, canShare }: ReportBuilderProps) {
  const router = useRouter();
  const [datasetKey, setDatasetKey] = useState<string>(initial?.dataset_key ?? datasets[0]?.key ?? '');
  const dataset = useMemo(() => datasets.find((d) => d.key === datasetKey), [datasets, datasetKey]);
  const [columns, setColumns] = useState<string[]>(initial?.columns ?? defaultColumns(dataset));
  const [filters, setFilters] = useState<DatasetFilterValues>(initial?.filters ?? {});
  const [sortColumn, setSortColumn] = useState<string>(initial?.sort_column ?? '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initial?.sort_direction ?? 'asc');
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [shared, setShared] = useState(initial?.is_shared ?? false);
  const [preview, setPreview] = useState<ReportRunResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  function changeDataset(key: string): void {
    if (!key || key === datasetKey) return;
    const ds = datasets.find((d) => d.key === key);
    setDatasetKey(key);
    setColumns(defaultColumns(ds));
    setFilters({});
    setSortColumn('');
  }

  // Xem truoc tu dong (tre 400ms sau thay doi)
  useEffect(() => {
    if (!datasetKey) return;
    const t = setTimeout(async () => {
      setLoading(true);
      setPreviewError(null);
      const res = await apiRequest<ReportRunResult>('/api/saved-reports/preview', 'POST', {
        dataset_key: datasetKey,
        columns,
        filters,
        sort_column: sortColumn || null,
        sort_direction: sortDir,
      });
      setLoading(false);
      if (res.success) setPreview(res.data);
      else {
        setPreview(null);
        setPreviewError(res.error);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [datasetKey, columns, filters, sortColumn, sortDir]);

  function toggleColumn(key: string): void {
    setColumns((cols) => (cols.includes(key) ? cols.filter((c) => c !== key) : [...cols, key]));
  }

  function move(key: string, delta: -1 | 1): void {
    setColumns((cols) => {
      const i = cols.indexOf(key);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= cols.length) return cols;
      const next = [...cols];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function setFilter(name: string, value: string): void {
    setFilters((f) => {
      const next = { ...f };
      if (value) next[name] = value;
      else delete next[name];
      return next;
    });
  }

  async function onSave(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    const body = {
      name,
      description: description || null,
      dataset_key: datasetKey,
      columns,
      filters,
      sort_column: sortColumn || null,
      sort_direction: sortDir,
      is_shared: shared,
    };
    const res = initial
      ? await apiRequest<{ id: number }>(`/api/saved-reports/${initial.id}`, 'PUT', body)
      : await apiRequest<{ id: number }>('/api/saved-reports', 'POST', body);
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setErrors(res.details ?? {});
      return;
    }
    router.push(`/reports/${initial?.id ?? res.data.id}`);
    router.refresh();
  }

  const datasetOptions = datasets.map((d) => ({ value: d.key, label: `${d.group} · ${d.title}` }));
  const colMeta = new Map((dataset?.columns ?? []).map((c) => [c.key, c]));
  const exportQs = new URLSearchParams({ ...filters, columns: columns.join(','), ...(sortColumn ? { sort: sortColumn, dir: sortDir } : {}) });
  const fieldErr = (k: string) => errors[k]?.map((m) => <p key={m} className="mt-1 text-xs text-red-600">{m}</p>);

  return (
    <form onSubmit={onSave} className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6">
        {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}
        <section className="card p-5" data-tour="report-builder-dataset">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">1. Bộ dữ liệu</h2>
          <SelectField options={datasetOptions} value={datasetKey} onChange={changeDataset} clearable={false} />
          {dataset && <p className="mt-2 text-xs text-slate-500">{dataset.description}</p>}
        </section>

        {dataset && dataset.filters.length > 0 && (
          <section className="card p-5" data-tour="report-builder-filters">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">2. Bộ lọc</h2>
            <div className="space-y-3">
              {dataset.filters.map((f) => (
                <FilterInput key={f.name} filter={f} value={filters[f.name] ?? ''} onChange={(v) => setFilter(f.name, v)} />
              ))}
            </div>
          </section>
        )}

        <section className="card p-5" data-tour="report-builder-columns">
          <h2 className="mb-1 text-sm font-semibold text-slate-700">3. Cột hiển thị</h2>
          <p className="mb-3 text-xs text-slate-500">Tick để chọn, dùng mũi tên để đổi thứ tự cột.</p>
          {columns.length > 0 && (
            <ol className="mb-3 space-y-1">
              {columns.map((k, i) => (
                <li key={k} className="flex items-center gap-2 rounded-md bg-brand-50 px-2 py-1 text-sm">
                  <span className="w-5 text-xs text-slate-400">{i + 1}.</span>
                  <span className="flex-1 truncate text-slate-800">{colMeta.get(k)?.header ?? k}</span>
                  <button type="button" onClick={() => move(k, -1)} disabled={i === 0} className="px-1 text-slate-500 disabled:opacity-30" aria-label="Lên">
                    ↑
                  </button>
                  <button type="button" onClick={() => move(k, 1)} disabled={i === columns.length - 1} className="px-1 text-slate-500 disabled:opacity-30" aria-label="Xuống">
                    ↓
                  </button>
                  <button type="button" onClick={() => toggleColumn(k)} className="px-1 text-red-500" aria-label="Bỏ cột">
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {(dataset?.columns ?? [])
              .filter((c) => !columns.includes(c.key))
              .map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" checked={false} onChange={() => toggleColumn(c.key)} className="h-4 w-4 accent-brand-600" />
                  {c.header}
                </label>
              ))}
          </div>
          {fieldErr('columns')}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div>
              <label className="label">Sắp xếp theo</label>
              <SelectField
                options={(dataset?.columns ?? []).map((c) => ({ value: c.key, label: c.header }))}
                value={sortColumn}
                onChange={setSortColumn}
                placeholder="Mặc định"
              />
            </div>
            <div>
              <label className="label">Thứ tự</label>
              <SelectField
                options={[
                  { value: 'asc', label: 'Tăng dần' },
                  { value: 'desc', label: 'Giảm dần' },
                ]}
                value={sortDir}
                onChange={(v) => setSortDir(v === 'desc' ? 'desc' : 'asc')}
                clearable={false}
              />
            </div>
          </div>
        </section>

        <section className="card space-y-3 p-5" data-tour="report-builder-save">
          <h2 className="text-sm font-semibold text-slate-700">4. Lưu báo cáo</h2>
          <div>
            <label className="label" htmlFor="rb-name">
              Tên báo cáo <span className="text-red-500">*</span>
            </label>
            <input id="rb-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: Nhân viên thử việc phòng IT" />
            {fieldErr('name')}
          </div>
          <div>
            <label className="label" htmlFor="rb-desc">
              Mô tả
            </label>
            <textarea id="rb-desc" className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {canShare && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="h-4 w-4 accent-brand-600" />
              Chia sẻ cho mọi người có quyền xem bộ dữ liệu này
            </label>
          )}
          {fieldErr('is_shared')}
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={saving || !name.trim() || columns.length === 0}
              className="rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : initial ? 'Lưu thay đổi' : 'Lưu báo cáo'}
            </button>
            <Link href={initial ? `/reports/${initial.id}` : '/reports'} className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm text-slate-600 hover:bg-slate-50">
              Hủy
            </Link>
          </div>
        </section>
      </div>

      <section className="card min-w-0 xl:col-span-2" data-tour="report-builder-preview">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-base font-semibold text-slate-800">Xem trước</h2>
            <p className="text-xs text-slate-500">
              {loading ? 'Đang tải...' : preview ? `${preview.total} dòng${preview.truncated ? ' · hiển thị 50 dòng đầu' : ''}` : ''}
            </p>
          </div>
          {datasetKey && columns.length > 0 && (
            <span className="flex gap-1">
              <a href={`/api/exports/${datasetKey}?${exportQs.toString()}&format=xlsx`} download className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">
                ⬇ Excel
              </a>
              <a href={`/api/exports/${datasetKey}?${exportQs.toString()}&format=pdf`} download className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">
                ⬇ PDF
              </a>
            </span>
          )}
        </header>
        {previewError && <p className="px-5 py-4 text-sm text-red-600">{previewError}</p>}
        <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
          <table className="table-base">
            <thead>
              <tr>
                {(preview?.columns ?? []).map((c) => (
                  <th key={c.key} className={isNumericFormat(c.format) ? 'text-right' : ''}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {preview && preview.rows.length === 0 && (
                <tr>
                  <td colSpan={preview.columns.length || 1} className="py-10 text-center text-slate-400">
                    Không có dữ liệu phù hợp bộ lọc
                  </td>
                </tr>
              )}
              {preview?.rows.map((r, i) => (
                <tr key={i}>
                  {preview.columns.map((c) => (
                    <td key={c.key} className={`whitespace-nowrap ${isNumericFormat(c.format) ? 'text-right tabular-nums' : ''}`}>
                      {formatCell(r[c.key], c.format)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </form>
  );
}

function FilterInput({ filter, value, onChange }: { filter: DatasetFilterMeta; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500">{filter.label}</label>
      {filter.type === 'select' || filter.type === 'year' || filter.type === 'month' ? (
        <SelectField options={filter.options ?? []} value={value} onChange={onChange} emptyLabel="Tất cả" />
      ) : (
        <input
          className="input"
          type={filter.type === 'date' ? 'date' : filter.type === 'number' ? 'number' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={filter.type === 'search' ? 'Nhập từ khóa...' : undefined}
        />
      )}
    </div>
  );
}
