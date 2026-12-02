'use client';

import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { useTouchDrag } from '@/components/dnd/useTouchDrag';
import { apiRequest } from '@/lib/client-api';
import type { AutoScheduleApplyResult, AutoScheduleDemandRow, AutoScheduleOptions, AutoSchedulePreview } from '@/types/auto-schedule';
import type { ScheduleCell, ScheduleShift, WeekSchedule } from '@/types/schedule';
import { AutoScheduleDialog, AutoSchedulePreviewPanel, DEFAULT_AUTO_OPTIONS, demandFromSchedule } from './AutoSchedulePanel';

const WEEKDAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const DRAG_MIME = 'application/x-hrm-shift';

/** Du lieu keo: tu bang ca (shift) hoac tu 1 o lich (cell) */
type DragPayload = { kind: 'shift'; shiftId: number } | { kind: 'cell'; key: string; shiftId: number; source: ScheduleCell['source'] };

interface Toast {
  id: number;
  type: 'ok' | 'error' | 'info';
  text: string;
}

const keyOf = (employeeId: number, date: string): string => `${employeeId}|${date}`;
const parseKey = (key: string): { employee_id: number; date: string } => {
  const [id, date] = key.split('|');
  return { employee_id: Number(id), date };
};
const hhmm = (t: string): string => t.slice(0, 5);

function encode(p: DragPayload): string {
  return JSON.stringify(p);
}
function decode(raw: string): DragPayload | null {
  try {
    const v = JSON.parse(raw) as DragPayload;
    return v && (v.kind === 'shift' || v.kind === 'cell') ? v : null;
  } catch {
    return null;
  }
}

/**
 * Lich ca tuan dang luoi nhan vien x ngay, keo-tha de dieu chinh ca tung ngay.
 * Moi thay doi chi tao/xoa "ca dieu chinh 1 ngay"; phan ca co dinh giu nguyen.
 */
export function ScheduleBoard({
  schedule,
  canEdit: canManage,
  filter = {},
}: {
  schedule: WeekSchedule;
  canEdit: boolean;
  /** Bo loc dang ap dung tren trang (de xep ca tu dong cung pham vi nhan vien) */
  filter?: { department_id?: string; search?: string };
}) {
  const router = useRouter();
  const { confirm } = useFeedback();
  /* ---- Xep ca tu dong ---- */
  const [autoOpen, setAutoOpen] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [preview, setPreview] = useState<AutoSchedulePreview | null>(null);
  const [autoInput, setAutoInput] = useState<{ demand: AutoScheduleDemandRow[]; options: AutoScheduleOptions } | null>(null);
  const defaultDemand = useMemo(() => demandFromSchedule(schedule), [schedule]);
  /** Dang xem truoc phuong an -> tam khoa keo-tha / menu de tranh nham lan */
  const canEdit = canManage && !preview;
  const [cells, setCells] = useState<Record<string, ScheduleCell>>(schedule.cells);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());
  /** Menu chuot phai: vi tri + cac o ap dung */
  const [menu, setMenu] = useState<{ x: number; y: number; keys: string[] } | null>(null);
  /** Hop thoai "Sua ca" cho cac o */
  const [editKeys, setEditKeys] = useState<string[] | null>(null);

  useEffect(() => {
    setCells(schedule.cells);
    setSelected(new Set());
    setPreview(null);
    setAutoInput(null);
  }, [schedule]);

  const shiftById = useMemo(() => new Map(schedule.shifts.map((s) => [s.id, s])), [schedule.shifts]);
  const locked = useMemo(() => new Set(schedule.locked_days), [schedule.locked_days]);
  const { employees, days } = schedule;

  function toast(type: Toast['type'], text: string): void {
    const id = ++toastSeq.current;
    setToasts((t) => [...t, { id, type, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }

  const editable = (key: string): boolean => canEdit && !locked.has(parseKey(key).date);

  /** Goi API, cap nhat lac quan; that bai -> hoan tac */
  async function run(optimistic: Record<string, ScheduleCell>, call: () => ReturnType<typeof apiRequest>, okText?: string): Promise<void> {
    const before = cells;
    setCells((c) => ({ ...c, ...optimistic }));
    setBusy(true);
    const res = await call();
    setBusy(false);
    if (!res.success) {
      setCells(before);
      toast('error', res.error);
      return;
    }
    toast('ok', okText ?? res.message ?? 'Đã lưu');
    router.refresh();
  }

  function assign(keys: string[], shiftId: number): void {
    const targets = keys.filter(editable);
    if (targets.length === 0) {
      toast('error', canEdit ? 'Ô đã chọn thuộc tháng đã khóa công' : 'Bạn chỉ có quyền xem lịch ca');
      return;
    }
    const optimistic = Object.fromEntries(targets.map((k) => [k, { shift_id: shiftId, source: 'override' as const }]));
    const shift = shiftById.get(shiftId);
    void run(
      optimistic,
      () =>
        targets.length === 1
          ? apiRequest('/api/shift-schedule', 'PUT', { ...parseKey(targets[0]), shift_id: shiftId })
          : apiRequest('/api/shift-schedule', 'POST', { action: 'bulk', cells: targets.map(parseKey), shift_id: shiftId }),
      `Đã gán ${shift?.name ?? 'ca'} cho ${targets.length} ô`,
    );
  }

  function removeOverrides(keys: string[]): void {
    const targets = keys.filter((k) => editable(k) && (cells[k]?.source === 'override' || cells[k]?.source === 'off'));
    if (targets.length === 0) {
      toast('info', 'Các ô đã chọn đang theo phân ca cố định, không có điều chỉnh nào để khôi phục.');
      return;
    }
    // Ca thuc te sau khi xoa phu thuoc phan ca co dinh -> tai lai tu server
    const optimistic = Object.fromEntries(targets.map((k) => [k, { shift_id: null, source: 'none' as const }]));
    void run(optimistic, () => apiRequest('/api/shift-schedule', 'POST', { action: 'bulk', cells: targets.map(parseKey), shift_id: null }), `Đã khôi phục ${targets.length} ô theo phân ca cố định`);
  }

  /** Xoa ca cua ngay (ke ca ca co dinh / mac dinh): tao ca dieu chinh "nghi ngay nay" */
  function removeShift(keys: string[]): void {
    const targets = keys.filter((k) => editable(k) && cells[k]?.shift_id);
    if (targets.length === 0) {
      toast('info', canEdit ? 'Ô đã chọn không có ca để xóa hoặc thuộc tháng đã khóa công' : 'Bạn chỉ có quyền xem lịch ca');
      return;
    }
    const optimistic = Object.fromEntries(targets.map((k) => [k, { shift_id: null, source: 'off' as const }]));
    void run(optimistic, () => apiRequest('/api/shift-schedule', 'POST', { action: 'off', cells: targets.map(parseKey) }), `Đã xóa ca ở ${targets.length} ô`);
  }

  /** Mo menu chuot phai tai (x, y) cho o `key` (hoac ca nhom dang chon neu o nam trong nhom) */
  function openMenu(x: number, y: number, key: string): void {
    const keys = selected.size > 1 && selected.has(key) ? [...selected] : [key];
    if (keys.length === 1) setSelected(new Set([key]));
    setFocusKey(key);
    setMenu({ x, y, keys });
  }

  function dropOn(targetKey: string, payload: DragPayload): void {
    if (payload.kind === 'shift') {
      assign(selected.size > 1 && selected.has(targetKey) ? [...selected] : [targetKey], payload.shiftId);
      return;
    }
    if (payload.key === targetKey) return;
    if (!editable(targetKey) || !editable(payload.key)) {
      toast('error', canEdit ? 'Không thể thay đổi ô thuộc tháng đã khóa công' : 'Bạn chỉ có quyền xem lịch ca');
      return;
    }
    if (payload.source === 'override') {
      void run(
        { [payload.key]: { shift_id: null, source: 'none' }, [targetKey]: { shift_id: payload.shiftId, source: 'override' } },
        () => apiRequest('/api/shift-schedule', 'POST', { action: 'move', from: parseKey(payload.key), to: parseKey(targetKey), shift_id: payload.shiftId }),
        'Đã chuyển ca',
      );
    } else {
      // Ca co dinh / mac dinh: sao chep sang o dich (khong xoa lich co dinh)
      assign([targetKey], payload.shiftId);
    }
  }

  function dropOnTrash(payload: DragPayload): void {
    if (payload.kind === 'cell') removeShift([payload.key]);
  }

  function handleDrop(dropId: string, payload: DragPayload): void {
    setDragOver(null);
    if (dropId === 'trash') dropOnTrash(payload);
    else if (dropId.startsWith('cell:')) dropOn(dropId.slice(5), payload);
  }

  const touchDrag = useTouchDrag<DragPayload>({
    onDrop: (payload, dropId) => handleDrop(dropId, payload),
    onHover: (id) => setDragOver(id),
  });

  /* ---- HTML5 drag & drop ---- */
  function dragStart(e: DragEvent<HTMLElement>, payload: DragPayload): void {
    e.dataTransfer.setData(DRAG_MIME, encode(payload));
    e.dataTransfer.effectAllowed = payload.kind === 'shift' ? 'copy' : 'copyMove';
  }
  function dragOverZone(e: DragEvent<HTMLElement>, dropId: string): void {
    if (!canEdit || !e.dataTransfer.types.includes(DRAG_MIME)) return;
    e.preventDefault();
    if (dragOver !== dropId) setDragOver(dropId);
  }
  function drop(e: DragEvent<HTMLElement>, dropId: string): void {
    e.preventDefault();
    const payload = decode(e.dataTransfer.getData(DRAG_MIME));
    if (payload) handleDrop(dropId, payload);
    else setDragOver(null);
  }

  /* ---- Chon o / ban phim ---- */
  function clickCell(e: MouseEvent<HTMLDivElement>, key: string): void {
    setFocusKey(key);
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      setSelected((s) => {
        const next = new Set(s);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    } else setSelected(new Set([key]));
  }

  function focusCell(key: string): void {
    setFocusKey(key);
    cellRefs.current.get(key)?.focus();
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (!focusKey) return;
    // Dang xem truoc phuong an: chi cho di chuyen, khong cho phim tat chinh sua
    if (preview && !e.key.startsWith('Arrow')) return;
    const { employee_id, date } = parseKey(focusKey);
    const row = employees.findIndex((x) => x.id === employee_id);
    const col = days.indexOf(date);
    const move = (r: number, c: number): void => {
      const nr = Math.max(0, Math.min(employees.length - 1, r));
      const nc = Math.max(0, Math.min(days.length - 1, c));
      const k = keyOf(employees[nr].id, days[nc]);
      focusCell(k);
      if (e.shiftKey) setSelected((s) => new Set(s).add(k));
    };
    const targets = selected.size > 0 ? [...selected] : [focusKey];
    if (e.key === 'ArrowRight') move(row, col + 1);
    else if (e.key === 'ArrowLeft') move(row, col - 1);
    else if (e.key === 'ArrowDown') move(row + 1, col);
    else if (e.key === 'ArrowUp') move(row - 1, col);
    else if (e.key === ' ') {
      setSelected((s) => {
        const next = new Set(s);
        if (next.has(focusKey)) next.delete(focusKey);
        else next.add(focusKey);
        return next;
      });
    } else if (e.key === 'Delete' || e.key === 'Backspace') removeShift(targets);
    else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      const r = cellRefs.current.get(focusKey)?.getBoundingClientRect();
      if (r) openMenu(r.left + 8, r.bottom - 4, focusKey);
    }
    else if (e.key === 'Escape') setSelected(new Set());
    else if (/^[1-9]$/.test(e.key)) {
      const shift = schedule.shifts[Number(e.key) - 1];
      if (shift) assign(targets, shift.id);
    } else return;
    e.preventDefault();
  }

  async function copyPreviousWeek(): Promise<void> {
    if (
      !(await confirm({
        title: 'Sao chép lịch ca tuần trước',
        description: 'Các ca điều chỉnh của tuần trước sẽ được sao chép sang tuần này. Ca điều chỉnh hiện có trong tuần này sẽ bị thay thế.',
        confirmLabel: 'Sao chép',
        tone: 'warning',
      }))
    )
      return;
    setBusy(true);
    const res = await apiRequest<{ copied: number }>('/api/shift-schedule', 'POST', {
      action: 'copy_week',
      week: schedule.week_start,
      employee_ids: employees.map((x) => x.id),
    });
    setBusy(false);
    if (!res.success) toast('error', res.error);
    else {
      toast('ok', res.message ?? 'Đã sao chép');
      router.refresh();
    }
  }

  /* ---- Xep ca tu dong ---- */
  const autoBody = (demand: AutoScheduleDemandRow[], options: AutoScheduleOptions) => ({
    week: schedule.week_start,
    department_id: filter.department_id ? Number(filter.department_id) : null,
    search: filter.search || null,
    demand,
    options,
  });

  async function runAuto(demand: AutoScheduleDemandRow[], options: AutoScheduleOptions): Promise<void> {
    setAutoRunning(true);
    const res = await apiRequest<AutoSchedulePreview>('/api/shift-schedule/auto', 'POST', autoBody(demand, options));
    setAutoRunning(false);
    if (!res.success) {
      toast('error', res.error);
      return;
    }
    setAutoInput({ demand, options });
    setPreview(res.data);
    setAutoOpen(false);
    setSelected(new Set());
    setMenu(null);
  }

  async function applyAuto(): Promise<void> {
    if (!preview || !autoInput) return;
    const { score } = preview;
    const accepted = await confirm({
      title: 'Áp dụng phương án xếp ca',
      description: `${preview.pending_writes} ô lịch sẽ được cập nhật thành ca điều chỉnh theo ngày (đáp ứng ${score.coveragePct}% nhu cầu, độ công bằng ${score.fairnessPct}%). Phân ca cố định giữ nguyên, bạn có thể khôi phục từng ô bằng menu chuột phải.`,
      confirmLabel: 'Áp dụng',
      tone: score.coveragePct < 100 ? 'warning' : 'success',
    });
    if (!accepted) return;
    setBusy(true);
    const assignments = Object.entries(preview.cells)
      .filter(([, c]) => !c.fixed)
      .map(([k, c]) => ({ ...parseKey(k), shift_id: c.shift_id }));
    const res = await apiRequest<AutoScheduleApplyResult>('/api/shift-schedule/auto/apply', 'POST', {
      ...autoBody(autoInput.demand, autoInput.options),
      assignments,
    });
    setBusy(false);
    if (!res.success) {
      toast('error', res.error);
      return;
    }
    toast('ok', res.message ?? 'Đã áp dụng phương án');
    setPreview(null);
    router.refresh();
  }

  /** Thu tu hien ung "lap day" cac o moi: lan luot theo ngay, trong ngay theo thu tu nhan vien */
  const revealOrder = useMemo(() => {
    const order = new Map<string, number>();
    if (!preview) return order;
    for (const d of days) for (const emp of employees) if (preview.cells[keyOf(emp.id, d)]?.changed) order.set(keyOf(emp.id, d), order.size);
    return order;
  }, [preview, days, employees]);
  const revealStep = Math.max(8, Math.min(40, Math.floor(1400 / Math.max(1, revealOrder.size))));

  /* ---- Tong hop ---- */
  /** Ca hien thi: phuong an de xuat (khi xem truoc) hoac lich hien tai */
  const shownShift = (empId: number, d: string): number | null | undefined =>
    (preview ? preview.cells[keyOf(empId, d)] : cells[keyOf(empId, d)])?.shift_id;
  const dayTotals = useMemo(
    () =>
      days.map((d) => {
        const counts = new Map<number, number>();
        for (const emp of employees) {
          const sid = (preview ? preview.cells[keyOf(emp.id, d)] : cells[keyOf(emp.id, d)])?.shift_id;
          if (sid) counts.set(sid, (counts.get(sid) ?? 0) + 1);
        }
        return counts;
      }),
    [days, employees, cells, preview],
  );
  const hoursOf = (empId: number): number =>
    days.reduce((s, d) => {
      const sid = shownShift(empId, d);
      return s + (sid ? (shiftById.get(sid)?.work_hours ?? 0) : 0);
    }, 0);
  /** Nhu cau da nhap (khi xem truoc) cua ca `sid` ngay thu i */
  const demandOf = (sid: number, i: number): number | null => autoInput?.demand.find((r) => r.shift_id === sid)?.counts[i] ?? null;

  function menuTitle(keys: string[]): string {
    if (keys.length > 1) return `${keys.length} ô đã chọn`;
    const { employee_id, date } = parseKey(keys[0]);
    const emp = employees.find((x) => x.id === employee_id);
    const i = days.indexOf(date);
    return `${emp?.full_name ?? ''} · ${WEEKDAY_LABELS[i] ?? ''} ${date.slice(8, 10)}/${date.slice(5, 7)}`;
  }

  function chipClick(shift: ScheduleShift): void {
    const targets = selected.size > 0 ? [...selected] : focusKey ? [focusKey] : [];
    if (targets.length === 0) {
      toast('info', 'Kéo ca vào ô lịch, hoặc chọn ô (giữ Shift để chọn nhiều) rồi bấm ca.');
      return;
    }
    assign(targets, shift.id);
  }

  return (
    <div>
      {/* Bang ca de keo */}
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3" data-tour="schedule-palette">
        <span className="mr-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Ca làm việc</span>
        {schedule.shifts.map((s, i) => (
          <button
            key={s.id}
            type="button"
            draggable={canEdit}
            disabled={!canEdit || busy}
            onDragStart={(e) => dragStart(e, { kind: 'shift', shiftId: s.id })}
            onPointerDown={canEdit ? touchDrag({ kind: 'shift', shiftId: s.id }, s.name) : undefined}
            onClick={() => chipClick(s)}
            title={`${s.name}: ${hhmm(s.start_time)}–${hhmm(s.end_time)} (${s.work_hours} giờ). Phím tắt: ${i + 1}`}
            className="flex touch-none items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-3 pl-1 text-sm text-slate-700 shadow-sm hover:border-slate-300 disabled:cursor-default"
            style={{ cursor: canEdit ? 'grab' : 'default' }}
          >
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white" style={{ background: s.color }}>
              {i < 9 ? i + 1 : s.code}
            </span>
            {s.name}
            <span className="text-xs text-slate-400">
              {hhmm(s.start_time)}–{hhmm(s.end_time)}
            </span>
          </button>
        ))}
        {canEdit && (
          <>
            <div
              data-drop-id="trash"
              onDragOver={(e) => dragOverZone(e, 'trash')}
              onDragLeave={() => setDragOver((d) => (d === 'trash' ? null : d))}
              onDrop={(e) => drop(e, 'trash')}
              className={`ml-auto rounded-md border-2 border-dashed px-3 py-1 text-sm ${
                dragOver === 'trash' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-300 text-slate-500'
              }`}
            >
              🗑 Xóa ca (thả vào đây)
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={copyPreviousWeek}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Sao chép tuần trước
            </button>
          </>
        )}
        {canManage && (
          <button
            type="button"
            disabled={busy || autoRunning || employees.length === 0}
            onClick={() => setAutoOpen(true)}
            className={`${canEdit ? '' : 'ml-auto '}inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
              <path d="M12 3l1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6-4.6-1.9 4.6-1.9z M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
            </svg>
            Xếp ca tự động
          </button>
        )}
      </div>
      {preview && (
        <AutoSchedulePreviewPanel
          preview={preview}
          busy={busy || autoRunning}
          onApply={() => void applyAuto()}
          onRetry={() => autoInput && void runAuto(autoInput.demand, { ...autoInput.options, seed: autoInput.options.seed + 1 })}
          onAdjust={() => setAutoOpen(true)}
          onCancel={() => setPreview(null)}
        />
      )}
      <AutoScheduleDialog
        open={autoOpen}
        schedule={schedule}
        initialDemand={autoInput?.demand ?? defaultDemand}
        initialOptions={autoInput?.options ?? DEFAULT_AUTO_OPTIONS}
        running={autoRunning}
        onClose={() => setAutoOpen(false)}
        onRun={(demand, options) => void runAuto(demand, options)}
      />
      <p className="mb-3 text-xs text-slate-500">
        {preview
          ? 'Đang xem trước phương án tự động. Kéo thả và menu thao tác tạm khóa cho tới khi bạn áp dụng hoặc hủy phương án.'
          : canEdit
          ? 'Kéo ca vào ô để gán cho ngày đó (trên điện thoại: giữ rồi kéo). Chuột phải vào ô để sửa hoặc xóa ca. Kéo ca sang ô khác để chuyển, thả vào thùng rác để xóa. Giữ Shift hoặc Ctrl khi bấm để chọn nhiều ô, rồi bấm ca để gán hàng loạt. Bàn phím: mũi tên để di chuyển, Space để chọn, phím 1–9 để gán ca, Delete để xóa, Shift+F10 để mở menu.'
          : 'Bạn đang xem lịch ca (chỉ đọc).'}{' '}
        Ô viền đậm là ca điều chỉnh theo ngày, ô nền nhạt là ca theo phân ca cố định hoặc ca mặc định.
      </p>

      {preview && (
        <style>{`@keyframes hrm-auto-fill{0%{opacity:0;transform:scale(.6)}70%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion: reduce){.hrm-auto-fill{animation:none!important}}`}</style>
      )}
      <div className="card overflow-x-auto" data-tour="schedule-grid">
        <div
          role="grid"
          aria-label="Lịch ca theo tuần"
          aria-multiselectable="true"
          onKeyDown={onGridKey}
          className="grid min-w-[960px]"
          style={{ gridTemplateColumns: '220px repeat(7, minmax(100px, 1fr)) 80px' }}
        >
          {/* Tieu de */}
          <div role="columnheader" className="sticky left-0 z-10 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">
            Nhân viên
          </div>
          {days.map((d, i) => (
            <div key={d} role="columnheader" className="border-b border-l border-slate-200 bg-slate-50 px-2 py-2 text-center text-xs">
              <p className={`font-semibold ${i >= 5 ? 'text-red-600' : 'text-slate-700'}`}>{WEEKDAY_LABELS[i]}</p>
              <p className="text-slate-500">
                {d.slice(8, 10)}/{d.slice(5, 7)}
                {locked.has(d) && <span title="Tháng đã khóa công"> 🔒</span>}
              </p>
              {schedule.holidays[d] && <p className="mt-0.5 truncate rounded bg-violet-50 px-1 text-[10px] text-violet-700">{schedule.holidays[d]}</p>}
            </div>
          ))}
          <div role="columnheader" className="border-b border-l border-slate-200 bg-slate-50 px-2 py-2 text-center text-xs font-semibold text-slate-500">
            Giờ mỗi tuần
          </div>

          {/* Dong nhan vien */}
          {employees.length === 0 && (
            <div className="col-span-9 py-10 text-center text-sm text-slate-400">Không có nhân viên phù hợp với bộ lọc</div>
          )}
          {employees.map((emp) => (
            <div key={emp.id} role="row" className="contents">
              <div role="rowheader" className="sticky left-0 z-10 border-b border-slate-100 bg-white px-3 py-2">
                <p className="truncate text-sm font-medium text-slate-800">{emp.full_name}</p>
                <p className="truncate text-xs text-slate-500">
                  {emp.employee_code}
                  {emp.department_name ? ` · ${emp.department_name}` : ''}
                </p>
              </div>
              {days.map((d) => {
                const key = keyOf(emp.id, d);
                const cell = cells[key];
                const shift = cell?.shift_id ? shiftById.get(cell.shift_id) : undefined;
                const dropId = `cell:${key}`;
                const isSelected = selected.has(key);
                const isLocked = locked.has(d);
                const leave = schedule.leaves[key];
                const proposed = preview?.cells[key];
                const proposedShift = proposed?.shift_id ? shiftById.get(proposed.shift_id) : undefined;
                const revealIndex = revealOrder.get(key);
                return (
                  <div
                    key={key}
                    ref={(el) => {
                      if (el) cellRefs.current.set(key, el);
                      else cellRefs.current.delete(key);
                    }}
                    role="gridcell"
                    aria-selected={isSelected}
                    aria-label={`${emp.full_name}, ${d}: ${shift ? shift.name : 'Nghỉ'}${leave ? `, nghỉ phép ${leave}` : ''}`}
                    tabIndex={focusKey === key || (!focusKey && emp === employees[0] && d === days[0]) ? 0 : -1}
                    data-drop-id={dropId}
                    onClick={(e) => clickCell(e, key)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openMenu(e.clientX, e.clientY, key);
                    }}
                    onFocus={() => setFocusKey(key)}
                    onDragOver={(e) => (isLocked ? undefined : dragOverZone(e, dropId))}
                    onDragLeave={() => setDragOver((x) => (x === dropId ? null : x))}
                    onDrop={(e) => drop(e, dropId)}
                    className={`relative min-h-14 border-b border-l border-slate-100 p-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset ${
                      isLocked ? 'bg-slate-50' : ''
                    } ${dragOver === dropId ? 'bg-brand-50 ring-2 ring-brand-400 ring-inset' : ''} ${isSelected ? 'bg-brand-50/70 ring-1 ring-brand-500 ring-inset' : ''}`}
                  >
                    {proposed && (
                      <div
                        className={proposed.changed ? 'hrm-auto-fill rounded ring-2 ring-emerald-500 ring-offset-1' : ''}
                        style={
                          proposed.changed && revealIndex !== undefined
                            ? { animation: `hrm-auto-fill 380ms ease-out ${revealIndex * revealStep}ms both` }
                            : undefined
                        }
                        title={
                          proposed.fixed
                            ? 'Giữ nguyên (tháng đã khóa công hoặc ô đã điều chỉnh tay)'
                            : proposed.changed
                              ? `Đề xuất mới${shift ? ` (hiện tại: ${shift.name})` : ''}`
                              : 'Không đổi so với lịch hiện tại'
                        }
                      >
                        {proposedShift ? (
                          <div
                            className="rounded px-1.5 py-1 text-xs select-none"
                            style={{
                              background: proposed.changed ? proposedShift.color : `${proposedShift.color}22`,
                              color: proposed.changed ? '#ffffff' : 'inherit',
                              borderLeft: `3px solid ${proposedShift.color}`,
                            }}
                          >
                            <span className="block truncate font-medium">
                              {proposed.fixed && '🔒 '}
                              {proposedShift.name}
                            </span>
                            <span className="block opacity-80">
                              {hhmm(proposedShift.start_time)}–{hhmm(proposedShift.end_time)}
                            </span>
                          </div>
                        ) : proposed.changed ? (
                          <span className="block rounded border border-dashed border-emerald-500 bg-emerald-50 py-2 text-center text-xs text-emerald-700">
                            Nghỉ (đề xuất)
                          </span>
                        ) : (
                          <span className="block pt-3 text-center text-xs text-slate-300">Nghỉ</span>
                        )}
                      </div>
                    )}
                    {!proposed && shift && (
                      <div
                        draggable={canEdit && !isLocked}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          dragStart(e, { kind: 'cell', key, shiftId: shift.id, source: cell.source });
                        }}
                        onPointerDown={canEdit && !isLocked ? touchDrag({ kind: 'cell', key, shiftId: shift.id, source: cell.source }, shift.name) : undefined}
                        title={`${shift.name} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)} · ${
                          cell.source === 'override' ? 'Ca điều chỉnh theo ngày' : cell.source === 'recurring' ? 'Theo phân ca cố định' : 'Ca mặc định'
                        }`}
                        className="touch-none rounded px-1.5 py-1 text-xs select-none"
                        style={{
                          background: cell.source === 'override' ? shift.color : `${shift.color}22`,
                          color: cell.source === 'override' ? '#ffffff' : 'inherit',
                          borderLeft: `3px solid ${shift.color}`,
                          cursor: canEdit && !isLocked ? 'grab' : 'default',
                        }}
                      >
                        <span className="block truncate font-medium">{shift.name}</span>
                        <span className="block opacity-80">
                          {hhmm(shift.start_time)}–{hhmm(shift.end_time)}
                        </span>
                      </div>
                    )}
                    {!proposed && !shift && cell?.source === 'off' && (
                      <span
                        className="block rounded border border-dashed border-slate-300 py-2 text-center text-xs text-slate-500"
                        title="Đã xóa ca ngày này (nghỉ). Chuột phải và chọn Khôi phục để trở về phân ca cố định."
                      >
                        Nghỉ (đã xóa ca)
                      </span>
                    )}
                    {!proposed && !shift && cell?.source !== 'off' && <span className="block pt-3 text-center text-xs text-slate-300">Nghỉ</span>}
                    {leave && <span className="mt-0.5 block truncate rounded bg-amber-50 px-1 text-[10px] text-amber-700">🌴 {leave}</span>}
                  </div>
                );
              })}
              <div
                className={`border-b border-l border-slate-100 px-2 py-2 text-center text-sm font-medium tabular-nums ${
                  preview && hoursOf(emp.id) > (autoInput?.options.max_weekly_hours ?? 48) ? 'text-red-600' : 'text-slate-700'
                }`}
              >
                {hoursOf(emp.id)}g
                {preview?.employees[emp.id] && (
                  <span className="block text-[10px] font-normal text-slate-400" title="Số ca đêm · số ca cuối tuần và ngày lễ">
                    Đêm {preview.employees[emp.id].nights} · CT {preview.employees[emp.id].weekends}
                  </span>
                )}
              </div>
            </div>
          ))}

          {/* Tong hop theo ngay */}
          {employees.length > 0 && (
            <>
              <div className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Số người mỗi ca</div>
              {dayTotals.map((counts, i) => (
                <div key={days[i]} className="border-l border-slate-200 bg-slate-50 px-1.5 py-1.5">
                  {counts.size === 0 ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    [...counts.entries()].map(([sid, n]) => {
                      const s = shiftById.get(sid);
                      const need = preview ? demandOf(sid, i) : null;
                      const short = need !== null && n < need;
                      return (
                        <span
                          key={sid}
                          className={`mr-1 mb-0.5 inline-flex items-center gap-1 text-xs ${short ? 'font-semibold text-red-600' : 'text-slate-600'}`}
                          title={need !== null ? `${s?.name}: ${n}/${need} người` : s?.name}
                        >
                          <span className="h-2 w-2 rounded-full" style={{ background: s?.color }} />
                          {need !== null ? `${n}/${need}` : n}
                        </span>
                      );
                    })
                  )}
                </div>
              ))}
              <div className="border-l border-slate-200 bg-slate-50 px-2 py-2 text-center text-xs text-slate-500">
                {employees.reduce((s, e) => s + hoursOf(e.id), 0)}g
              </div>
            </>
          )}
        </div>
      </div>

      {menu && (
        <CellMenu
          x={menu.x}
          y={menu.y}
          title={menuTitle(menu.keys)}
          canEdit={canEdit && menu.keys.some(editable)}
          hasShift={menu.keys.some((k) => cells[k]?.shift_id)}
          hasAdjustment={menu.keys.some((k) => cells[k]?.source === 'override' || cells[k]?.source === 'off')}
          onClose={() => setMenu(null)}
          onEdit={() => setEditKeys(menu.keys)}
          onDelete={() => removeShift(menu.keys)}
          onRestore={() => removeOverrides(menu.keys)}
        />
      )}
      <EditShiftDialog
        open={editKeys !== null}
        title={editKeys ? menuTitle(editKeys) : ''}
        shifts={schedule.shifts}
        current={editKeys && editKeys.length === 1 ? (cells[editKeys[0]]?.shift_id ?? null) : null}
        onClose={() => setEditKeys(null)}
        onSave={(value) => {
          const keys = editKeys ?? [];
          setEditKeys(null);
          if (value === 'off') removeShift(keys);
          else assign(keys, value);
        }}
      />

      <div className="pointer-events-none fixed right-4 bottom-4 z-50 space-y-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`max-w-sm rounded-md px-4 py-2 text-sm text-white shadow-lg ${
              t.type === 'ok' ? 'bg-emerald-600' : t.type === 'error' ? 'bg-red-600' : 'bg-slate-700'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Menu chuot phai cua o lich                                          */
/* ------------------------------------------------------------------ */

const MENU_W = 232;

function CellMenu({
  x,
  y,
  title,
  canEdit,
  hasShift,
  hasAdjustment,
  onClose,
  onEdit,
  onDelete,
  onRestore,
}: {
  x: number;
  y: number;
  title: string;
  canEdit: boolean;
  hasShift: boolean;
  hasAdjustment: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Giu menu trong man hinh + dong khi bam ra ngoai / Esc / cuon / doi kich thuoc
  useEffect(() => {
    const el = ref.current;
    if (el) {
      const h = el.offsetHeight;
      setPos({ left: Math.min(x, window.innerWidth - MENU_W - 8), top: y + h > window.innerHeight - 8 ? Math.max(8, y - h) : y });
      el.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    }
    const close = (e: Event): void => {
      if (e.type === 'mousedown' && ref.current?.contains(e.target as Node)) return;
      closeRef.current();
    };
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [x, y]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  }

  const item = (label: string, onClick: () => void, opts: { disabled?: boolean; danger?: boolean; hint?: string; icon: string }) => (
    <button
      type="button"
      role="menuitem"
      disabled={opts.disabled}
      title={opts.hint}
      onClick={() => {
        onClose();
        onClick();
      }}
      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm outline-none disabled:cursor-not-allowed disabled:opacity-45 ${
        opts.danger ? 'text-red-600 hover:bg-red-50 focus:bg-red-50' : 'text-slate-700 hover:bg-slate-100 focus:bg-slate-100'
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path d={opts.icon} />
      </svg>
      {label}
    </button>
  );

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`Thao tác ca: ${title}`}
      onKeyDown={onMenuKey}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[60] rounded-lg border border-slate-200 bg-white p-1 shadow-xl"
      style={{ left: pos.left, top: pos.top, width: MENU_W }}
    >
      <p className="truncate px-2.5 pt-1 pb-1.5 text-xs font-medium text-slate-500">{title}</p>
      {item('Sửa ca…', onEdit, { disabled: !canEdit, icon: 'M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z M13.5 6.5l3 3', hint: canEdit ? undefined : 'Không có quyền hoặc tháng đã khóa công' })}
      {item('Xóa ca', onDelete, {
        disabled: !canEdit || !hasShift,
        danger: true,
        icon: 'M4 7h16 M10 11v6 M14 11v6 M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12 M9 7V4h6v3',
        hint: hasShift ? 'Xóa ca của ngày này (nghỉ)' : 'Ô không có ca',
      })}
      {hasAdjustment &&
        item('Khôi phục theo phân ca cố định', onRestore, {
          disabled: !canEdit,
          icon: 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5',
        })}
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Hop thoai "Sua ca"                                                  */
/* ------------------------------------------------------------------ */

function EditShiftDialog({
  open,
  title,
  shifts,
  current,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  shifts: ScheduleShift[];
  current: number | null;
  onClose: () => void;
  onSave: (value: number | 'off') => void;
}) {
  const [value, setValue] = useState<number | 'off' | null>(current);
  useEffect(() => {
    if (open) setValue(current);
  }, [open, current]);

  return (
    <Dialog open={open} onClose={onClose} className="relative z-[70]">
      <div className="fixed inset-0 bg-slate-900/40" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
          <DialogTitle className="text-base font-semibold text-slate-900">Sửa ca</DialogTitle>
          <p className="mt-0.5 text-sm text-slate-500">{title}</p>
          <div className="mt-4 space-y-2" role="radiogroup" aria-label="Chọn ca">
            {shifts.map((s) => (
              <label
                key={s.id}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 ${
                  value === s.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input type="radio" name="edit-shift" className="sr-only" checked={value === s.id} onChange={() => setValue(s.id)} />
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="flex-1 text-sm font-medium text-slate-800">{s.name}</span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {hhmm(s.start_time)}–{hhmm(s.end_time)} · {s.work_hours}g
                </span>
              </label>
            ))}
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 ${
                value === 'off' ? 'border-red-400 bg-red-50 ring-1 ring-red-400' : 'border-slate-300 hover:border-slate-400'
              }`}
            >
              <input type="radio" name="edit-shift" className="sr-only" checked={value === 'off'} onChange={() => setValue('off')} />
              <span className="h-3 w-3 shrink-0 rounded-full border border-slate-400" />
              <span className="flex-1 text-sm font-medium text-slate-800">Nghỉ ngày này</span>
              <span className="text-xs text-slate-500">Xóa ca</span>
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
              Hủy
            </button>
            <button
              type="button"
              disabled={value === null}
              onClick={() => value !== null && onSave(value)}
              className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              Lưu
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
