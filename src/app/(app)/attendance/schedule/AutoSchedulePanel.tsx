'use client';

import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useEffect, useMemo, useState } from 'react';
import type { AutoScheduleDemandRow, AutoScheduleOptions, AutoSchedulePreview } from '@/types/auto-schedule';
import type { WeekSchedule } from '@/types/schedule';

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const hhmm = (t: string): string => t.slice(0, 5);

export const DEFAULT_AUTO_OPTIONS: AutoScheduleOptions = {
  max_weekly_hours: 48,
  min_rest_hours: 12,
  max_consecutive_days: 6,
  keep_current_overrides: true,
  fairness: true,
  minimize_changes: true,
  seed: 1,
};

/** Nhu cau mac dinh = so nguoi dang co ca do trong lich hien tai (khong tinh nguoi nghi phep) */
export function demandFromSchedule(schedule: WeekSchedule): AutoScheduleDemandRow[] {
  return schedule.shifts.map((s) => ({
    shift_id: s.id,
    counts: schedule.days.map(
      (d) => schedule.employees.filter((e) => !schedule.leaves[`${e.id}|${d}`] && schedule.cells[`${e.id}|${d}`]?.shift_id === s.id).length,
    ),
  }));
}

/* ------------------------------------------------------------------ */
/* Hop thoai: ma tran nhu cau + tuy chon                               */
/* ------------------------------------------------------------------ */

export function AutoScheduleDialog({
  open,
  schedule,
  initialDemand,
  initialOptions,
  running,
  onClose,
  onRun,
}: {
  open: boolean;
  schedule: WeekSchedule;
  initialDemand: AutoScheduleDemandRow[];
  initialOptions: AutoScheduleOptions;
  running: boolean;
  onClose: () => void;
  onRun: (demand: AutoScheduleDemandRow[], options: AutoScheduleOptions) => void;
}) {
  const [demand, setDemand] = useState(initialDemand);
  const [options, setOptions] = useState(initialOptions);
  useEffect(() => {
    if (open) {
      setDemand(initialDemand);
      setOptions(initialOptions);
    }
  }, [open, initialDemand, initialOptions]);

  const maxPerCell = schedule.employees.length;
  const shiftById = useMemo(() => new Map(schedule.shifts.map((s) => [s.id, s])), [schedule.shifts]);
  const dayTotals = schedule.days.map((_, d) => demand.reduce((a, r) => a + (r.counts[d] ?? 0), 0));
  const totalSlots = dayTotals.reduce((a, b) => a + b, 0);
  const totalHours = demand.reduce((a, r) => a + r.counts.reduce((x, y) => x + y, 0) * (shiftById.get(r.shift_id)?.work_hours ?? 0), 0);
  const capacity = schedule.employees.length * options.max_weekly_hours;

  function setCount(shiftId: number, day: number, raw: string): void {
    const n = Math.max(0, Math.min(maxPerCell, Math.floor(Number(raw) || 0)));
    setDemand((rows) => rows.map((r) => (r.shift_id === shiftId ? { ...r, counts: r.counts.map((c, i) => (i === day ? n : c)) } : r)));
  }
  const setOpt = <K extends keyof AutoScheduleOptions>(k: K, v: AutoScheduleOptions[K]): void => setOptions((o) => ({ ...o, [k]: v }));

  const numberOpt = (label: string, k: 'max_weekly_hours' | 'min_rest_hours' | 'max_consecutive_days', min: number, max: number, hint: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input
        type="number"
        className="input tabular-nums"
        min={min}
        max={max}
        value={options[k]}
        onChange={(e) => setOpt(k, Math.max(min, Math.min(max, Number(e.target.value) || min)))}
      />
      <span className="mt-1 block text-xs text-slate-500">{hint}</span>
    </label>
  );

  const toggle = (label: string, k: 'keep_current_overrides' | 'fairness' | 'minimize_changes', hint: string) => (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:border-slate-300">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={options[k]} onChange={(e) => setOpt(k, e.target.checked)} />
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <Dialog open={open} onClose={() => !running && onClose()} className="relative z-[70]">
      <div className="fixed inset-0 bg-slate-900/40" aria-hidden="true" />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-start justify-center p-4 sm:items-center">
          <DialogPanel className="w-full max-w-4xl rounded-xl bg-white shadow-2xl">
            <div className="border-b border-slate-200 px-6 py-4">
              <DialogTitle className="text-base font-semibold text-slate-900">Xếp ca tự động</DialogTitle>
              <p className="mt-0.5 text-sm text-slate-500">
                Nhập số người cần cho từng ca mỗi ngày. Hệ thống đề xuất phương án tuân thủ Bộ luật Lao động 2019; lịch chỉ thay đổi sau khi bạn
                bấm áp dụng.
              </p>
            </div>

            <div className="space-y-6 px-6 py-5">
              <section>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800">Nhu cầu nhân sự (số người mỗi ca, mỗi ngày)</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDemand(demandFromSchedule(schedule))}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      Theo lịch hiện tại
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemand((rows) => rows.map((r) => ({ ...r, counts: r.counts.map(() => 0) })))}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      Đặt tất cả về 0
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Ca làm việc</th>
                        {schedule.days.map((d, i) => (
                          <th key={d} className="px-1 py-2 text-center font-semibold">
                            <span className={i >= 5 ? 'text-red-600' : 'text-slate-700'}>{WEEKDAY_SHORT[i]}</span>
                            <span className="block font-normal">
                              {d.slice(8, 10)}/{d.slice(5, 7)}
                            </span>
                            {schedule.holidays[d] && (
                              <span className="block truncate text-[10px] font-normal text-violet-700" title={schedule.holidays[d]}>
                                Ngày lễ
                              </span>
                            )}
                            {schedule.locked_days.includes(d) && <span className="block text-[10px] font-normal text-slate-500">Đã khóa công</span>}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {demand.map((row) => {
                        const s = shiftById.get(row.shift_id);
                        if (!s) return null;
                        return (
                          <tr key={row.shift_id} className="border-t border-slate-100">
                            <td className="px-3 py-1.5">
                              <span className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                                <span className="font-medium text-slate-800">{s.name}</span>
                              </span>
                              <span className="block pl-[18px] text-xs text-slate-500">
                                {hhmm(s.start_time)}–{hhmm(s.end_time)} · {s.work_hours} giờ
                              </span>
                            </td>
                            {row.counts.map((c, d) => (
                              <td key={d} className="px-1 py-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={maxPerCell}
                                  value={c}
                                  aria-label={`${s.name} ${WEEKDAY_SHORT[d]}`}
                                  onChange={(e) => setCount(row.shift_id, d, e.target.value)}
                                  onFocus={(e) => e.target.select()}
                                  className={`w-full rounded-md border px-1 py-1.5 text-center tabular-nums focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none ${
                                    c > 0 ? 'border-slate-300 bg-white text-slate-900' : 'border-slate-200 bg-slate-50 text-slate-400'
                                  }`}
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="border-t border-slate-200 bg-slate-50 text-xs">
                      <tr>
                        <td className="px-3 py-2 font-semibold text-slate-500">Tổng mỗi ngày</td>
                        {dayTotals.map((t, d) => (
                          <td
                            key={d}
                            className={`px-1 py-2 text-center font-semibold tabular-nums ${t > schedule.employees.length ? 'text-red-600' : 'text-slate-700'}`}
                            title={t > schedule.employees.length ? 'Vượt số nhân viên (mỗi người tối đa 1 ca một ngày)' : undefined}
                          >
                            {t}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className={`mt-2 text-xs ${totalHours > capacity ? 'text-red-600' : 'text-slate-500'}`}>
                  Tổng nhu cầu {totalSlots} lượt ca · {totalHours} giờ · {schedule.employees.length} nhân viên trong phạm vi (tối đa {capacity} giờ).
                  {schedule.locked_days.length > 0 && ' Ngày thuộc tháng đã khóa công được giữ nguyên.'}
                </p>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">Ràng buộc bắt buộc</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  {numberOpt('Giờ làm tối đa mỗi tuần', 'max_weekly_hours', 8, 48, 'Không vượt 48 giờ (Điều 105)')}
                  {numberOpt('Nghỉ tối thiểu giữa hai ca (giờ)', 'min_rest_hours', 12, 24, 'Ít nhất 12 giờ (Điều 109)')}
                  {numberOpt('Số ngày làm liên tiếp tối đa', 'max_consecutive_days', 1, 6, 'Mỗi tuần nghỉ ít nhất 1 ngày (Điều 111)')}
                </div>
                <p className="mt-2 text-xs text-slate-500">Luôn bảo đảm mỗi người tối đa 1 ca một ngày, không xếp vào ngày nghỉ phép đã duyệt, không đổi ô thuộc tháng đã khóa công.</p>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">Ưu tiên khi xếp ca</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  {toggle('Giữ các ô đã điều chỉnh tay', 'keep_current_overrides', 'Không thay đổi ca điều chỉnh hoặc ngày nghỉ đã đặt trong tuần')}
                  {toggle('Chia đều ca đêm, cuối tuần', 'fairness', 'Cân bằng số ca đêm, ca cuối tuần và ngày lễ giữa các nhân viên')}
                  {toggle('Hạn chế thay đổi', 'minimize_changes', 'Ưu tiên giữ ca giống lịch hiện tại của từng người')}
                </div>
              </section>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                disabled={running}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={running || totalSlots === 0}
                onClick={() => onRun(demand, options)}
                className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {running && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
                {running ? 'Đang tính toán…' : 'Tạo phương án'}
              </button>
            </div>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* The ket qua: diem + canh bao + nut ap dung                          */
/* ------------------------------------------------------------------ */

function Metric({ label, value, sub, tone = 'slate' }: { label: string; value: string; sub?: string; tone?: 'slate' | 'green' | 'red' | 'amber' }) {
  const color = { slate: 'text-slate-900', green: 'text-emerald-600', red: 'text-red-600', amber: 'text-amber-600' }[tone];
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold tabular-nums ${color}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function AutoSchedulePreviewPanel({
  preview,
  busy,
  onApply,
  onRetry,
  onAdjust,
  onCancel,
}: {
  preview: AutoSchedulePreview;
  busy: boolean;
  onApply: () => void;
  onRetry: () => void;
  onAdjust: () => void;
  onCancel: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const { score } = preview;
  const fixedViolations = preview.violations.length;
  const notes = preview.explanations;
  const visible = showAll ? notes : notes.slice(0, 5);

  return (
    <div className="card mb-4 border-emerald-200 p-4" role="region" aria-label="Phương án xếp ca tự động">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Phương án xếp ca tự động (xem trước)</h2>
          <p className="text-xs text-slate-500">
            Ô viền xanh là ca mới đề xuất. Lịch chỉ thay đổi khi bạn bấm áp dụng · {preview.pending_writes} ô sẽ được cập nhật · tính trong{' '}
            {preview.stats.elapsedMs} ms
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            Hủy
          </button>
          <button type="button" onClick={onAdjust} disabled={busy} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            Điều chỉnh nhu cầu
          </button>
          <button type="button" onClick={onRetry} disabled={busy} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            Phương án khác
          </button>
          <button
            type="button"
            onClick={onApply}
            disabled={busy || preview.pending_writes === 0}
            title={preview.pending_writes === 0 ? 'Phương án trùng với lịch hiện tại' : undefined}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            Áp dụng phương án
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Metric
          label="Đáp ứng nhu cầu"
          value={`${score.coveragePct}%`}
          sub={`${score.filled}/${score.required} lượt ca`}
          tone={score.coveragePct >= 100 ? 'green' : score.coveragePct >= 90 ? 'amber' : 'red'}
        />
        <Metric
          label="Ràng buộc bắt buộc"
          value={score.hardOk ? 'Đạt' : 'Không đạt'}
          sub={score.hardOk ? 'Giờ làm, nghỉ giữa ca, ngày nghỉ, nghỉ phép' : `${fixedViolations} vi phạm có sẵn ở ô cố định`}
          tone={score.hardOk ? 'green' : 'red'}
        />
        <Metric
          label="Độ công bằng"
          value={`${score.fairnessPct}%`}
          sub={`Ca đêm ${score.nightMin}–${score.nightMax} · cuối tuần ${score.weekendMin}–${score.weekendMax}`}
          tone={score.fairnessPct >= 90 ? 'green' : score.fairnessPct >= 75 ? 'amber' : 'red'}
        />
        <Metric label="Giờ làm mỗi người" value={`${score.hoursMin}–${score.hoursMax} giờ`} sub="Thấp nhất và cao nhất trong tuần" />
      </div>

      {notes.length > 0 ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-800">Cảnh báo và giải thích ({notes.length})</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-amber-900">
            {visible.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          {notes.length > 5 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-1 text-xs font-medium text-amber-800 underline">
              {showAll ? 'Thu gọn' : `Xem thêm ${notes.length - 5} mục`}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Phương án đáp ứng đầy đủ nhu cầu và tuân thủ mọi ràng buộc bắt buộc.
        </p>
      )}
    </div>
  );
}
