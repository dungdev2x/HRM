'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import type { ApiResponse } from '@/types';
import { IMPORT_TYPE_LABELS, type ImportCommitResult, type ImportPreview, type ImportType } from '@/types/report';

const DESCRIPTIONS: Record<ImportType, string> = {
  employees: 'Tạo mới hoặc cập nhật hồ sơ theo Mã NV. Ô để trống khi cập nhật sẽ giữ nguyên giá trị cũ.',
  attendance: 'Nhập giờ vào/ra từ máy chấm công. Hệ thống tự tính đi muộn, về sớm, số công theo ca làm việc.',
  employee_allowances: 'Gán phụ cấp cho nhân viên theo mã phụ cấp, mỗi dòng tạo một khoản phụ cấp mới.',
};

async function upload<T>(url: string, file: File): Promise<ApiResponse<T>> {
  const fd = new FormData();
  fd.append('file', file);
  try {
    const res = await fetch(url, { method: 'POST', body: fd });
    return ((await res.json().catch(() => null)) as ApiResponse<T> | null) ?? { success: false, error: `Lỗi ${res.status}` };
  } catch {
    return { success: false, error: 'Không kết nối được máy chủ' };
  }
}

/** Trinh nhap Excel: chon loai -> tai mau -> chon file -> xem truoc -> xac nhan */
export function ImportWizard({ types }: { types: ImportType[] }) {
  const router = useRouter();
  const { confirm } = useFeedback();
  const [type, setType] = useState<ImportType>(types[0]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportCommitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [onlyErrors, setOnlyErrors] = useState(false);

  function reset(nextType?: ImportType): void {
    if (nextType) setType(nextType);
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  }

  async function check(): Promise<void> {
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const res = await upload<ImportPreview>(`/api/imports/${type}/preview`, file);
    setBusy(false);
    if (res.success) setPreview(res.data);
    else {
      setPreview(null);
      setError(res.error);
    }
  }

  async function commit(): Promise<void> {
    if (!file || !preview) return;
    if (
      !(await confirm({
        title: 'Nhập dữ liệu',
        description: `Hệ thống sẽ nhập ${preview.valid} dòng hợp lệ vào cơ sở dữ liệu.${preview.invalid ? ` ${preview.invalid} dòng lỗi sẽ bị bỏ qua.` : ''}`,
        confirmLabel: 'Nhập dữ liệu',
        tone: 'primary',
      }))
    )
      return;
    setBusy(true);
    const res = await upload<ImportCommitResult>(`/api/imports/${type}/commit`, file);
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setResult(res.data);
    setPreview(null);
    router.refresh();
  }

  const rows = preview ? (onlyErrors ? preview.rows.filter((r) => r.errors.length) : preview.rows).slice(0, 300) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" data-tour="imports-types">
        {types.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={t === type}
            onClick={() => reset(t)}
            className={`rounded-lg border px-4 py-2 text-sm font-medium ${
              t === type ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {IMPORT_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="card space-y-4 p-5">
        <p className="text-sm text-slate-600">{DESCRIPTIONS[type]}</p>
        <ol className="grid gap-4 md:grid-cols-3">
          <li className="rounded-lg border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase">Bước 1</p>
            <p className="mt-1 mb-3 text-sm font-medium text-slate-800">Tải file mẫu và điền dữ liệu</p>
            <a
              href={`/api/imports/${type}/template`}
              download
              className="inline-flex rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
              data-tour="imports-template"
            >
              ⬇ Tải file mẫu
            </a>
          </li>
          <li className="rounded-lg border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase">Bước 2</p>
            <p className="mt-1 mb-3 text-sm font-medium text-slate-800">Chọn file và kiểm tra</p>
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setResult(null);
                setError(null);
              }}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
              data-tour="imports-file"
            />
            <button
              type="button"
              onClick={check}
              disabled={!file || busy}
              className="mt-3 rounded-md bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {busy && !preview ? 'Đang kiểm tra...' : 'Kiểm tra dữ liệu'}
            </button>
          </li>
          <li className="rounded-lg border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase">Bước 3</p>
            <p className="mt-1 mb-3 text-sm font-medium text-slate-800">Xác nhận nhập các dòng hợp lệ</p>
            <button
              type="button"
              onClick={commit}
              disabled={!preview || preview.valid === 0 || busy}
              className="rounded-md bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              data-tour="imports-commit"
            >
              {busy && preview ? 'Đang nhập...' : preview ? `Nhập ${preview.valid} dòng` : 'Nhập dữ liệu'}
            </button>
          </li>
        </ol>
        {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {result && (
          <div
            className={`rounded-md border px-4 py-3 text-sm ${
              result.errors.length ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            Đã nhập <strong>{result.success}</strong>/{result.total} dòng.
            {result.errors.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-xs">
                {result.errors.slice(0, 20).map((e) => (
                  <li key={e.row}>
                    Dòng {e.row}: {e.messages.join('; ')}
                  </li>
                ))}
                {result.errors.length > 20 && <li>Còn {result.errors.length - 20} dòng lỗi khác, xem chi tiết trong lịch sử nhập</li>}
              </ul>
            )}
          </div>
        )}
      </div>

      {preview && (
        <div className="card">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
            <div className="text-sm">
              <strong>{preview.file_name}</strong> · {preview.total} dòng ·{' '}
              <span className="text-emerald-700">{preview.valid} hợp lệ</span> ·{' '}
              <span className={preview.invalid ? 'text-red-600' : 'text-slate-500'}>{preview.invalid} lỗi</span>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} className="h-4 w-4 accent-brand-600" />
              Chỉ hiện dòng lỗi
            </label>
          </header>
          <div className="max-h-[520px] overflow-auto">
            <table className="table-base">
              <thead className="sticky top-0">
                <tr>
                  <th>Dòng</th>
                  <th>Kết quả</th>
                  {preview.columns.map((c) => (
                    <th key={c.key} className="whitespace-nowrap">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rows.map((r) => (
                  <tr key={r.row} className={r.errors.length ? 'bg-red-50/60' : ''}>
                    <td className="text-slate-500">{r.row}</td>
                    <td className="min-w-56">
                      {r.errors.length ? (
                        <ul className="space-y-0.5 text-xs text-red-700">
                          {r.errors.map((m) => (
                            <li key={m}>• {m}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">{r.action === 'update' ? 'Cập nhật' : 'Tạo mới'}</span>
                      )}
                    </td>
                    {preview.columns.map((c) => (
                      <td key={c.key} className="whitespace-nowrap">
                        {r.values[c.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.rows.length > 300 && <p className="px-5 py-2 text-xs text-slate-500">Hiển thị 300 dòng đầu.</p>}
        </div>
      )}
    </div>
  );
}
