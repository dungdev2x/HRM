'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { useTouchDrag } from '@/components/dnd/useTouchDrag';
import { apiRequest } from '@/lib/client-api';
import type { ScheduleCell, ScheduleShift, WeekSchedule } from '@/types/schedule';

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
export function ScheduleBoard({ schedule, canEdit }: { schedule: WeekSchedule; canEdit: boolean }) {
  const router = useRouter();
  const [cells, setCells] = useState<Record<string, ScheduleCell>>(schedule.cells);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    setCells(schedule.cells);
    setSelected(new Set());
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
    const targets = keys.filter((k) => editable(k) && cells[k]?.source === 'override');
    if (targets.length === 0) {
      toast('info', 'Chỉ xóa được ca điều chỉnh theo ngày. Ca cố định chỉnh ở trang "Phân ca".');
      return;
    }
    // Ca thuc te sau khi xoa phu thuoc phan ca co dinh -> tai lai tu server
    const optimistic = Object.fromEntries(targets.map((k) => [k, { shift_id: null, source: 'none' as const }]));
    void run(optimistic, () => apiRequest('/api/shift-schedule', 'POST', { action: 'bulk', cells: targets.map(parseKey), shift_id: null }), `Đã xóa ${targets.length} ca điều chỉnh`);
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
    if (payload.kind === 'cell') removeOverrides([payload.key]);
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
    } else if (e.key === 'Delete' || e.key === 'Backspace') removeOverrides(targets);
    else if (e.key === 'Escape') setSelected(new Set());
    else if (/^[1-9]$/.test(e.key)) {
      const shift = schedule.shifts[Number(e.key) - 1];
      if (shift) assign(targets, shift.id);
    } else return;
    e.preventDefault();
  }

  async function copyPreviousWeek(): Promise<void> {
    if (!window.confirm('Sao chép các ca điều chỉnh của tuần trước sang tuần này? Ca điều chỉnh hiện có trong tuần này sẽ bị thay thế.')) return;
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

  /* ---- Tong hop ---- */
  const dayTotals = useMemo(
    () =>
      days.map((d) => {
        const counts = new Map<number, number>();
        for (const emp of employees) {
          const sid = cells[keyOf(emp.id, d)]?.shift_id;
          if (sid) counts.set(sid, (counts.get(sid) ?? 0) + 1);
        }
        return counts;
      }),
    [days, employees, cells],
  );
  const hoursOf = (empId: number): number =>
    days.reduce((s, d) => {
      const sid = cells[keyOf(empId, d)]?.shift_id;
      return s + (sid ? (shiftById.get(sid)?.work_hours ?? 0) : 0);
    }, 0);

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
      </div>
      <p className="mb-3 text-xs text-slate-500">
        {canEdit
          ? 'Kéo ca vào ô để gán cho ngày đó (trên điện thoại: giữ rồi kéo). Kéo ca điều chỉnh sang ô khác để chuyển, thả vào thùng rác để xóa. Shift/Ctrl + bấm để chọn nhiều ô rồi bấm ca để gán hàng loạt. Bàn phím: mũi tên di chuyển, Space chọn, phím số 1–9 gán ca, Delete xóa.'
          : 'Bạn đang xem lịch ca (chỉ đọc).'}{' '}
        Viền đậm = ca điều chỉnh theo ngày; nền nhạt = theo lịch cố định / ca mặc định.
      </p>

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
            Giờ / tuần
          </div>

          {/* Dong nhan vien */}
          {employees.length === 0 && (
            <div className="col-span-9 py-10 text-center text-sm text-slate-400">Không có nhân viên trong phạm vi / bộ lọc</div>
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
                    onFocus={() => setFocusKey(key)}
                    onDragOver={(e) => (isLocked ? undefined : dragOverZone(e, dropId))}
                    onDragLeave={() => setDragOver((x) => (x === dropId ? null : x))}
                    onDrop={(e) => drop(e, dropId)}
                    className={`relative min-h-14 border-b border-l border-slate-100 p-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset ${
                      isLocked ? 'bg-slate-50' : ''
                    } ${dragOver === dropId ? 'bg-brand-50 ring-2 ring-brand-400 ring-inset' : ''} ${isSelected ? 'bg-brand-50/70 ring-1 ring-brand-500 ring-inset' : ''}`}
                  >
                    {shift && (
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
                    {!shift && <span className="block pt-3 text-center text-xs text-slate-300">Nghỉ</span>}
                    {leave && <span className="mt-0.5 block truncate rounded bg-amber-50 px-1 text-[10px] text-amber-700">🌴 {leave}</span>}
                  </div>
                );
              })}
              <div className="border-b border-l border-slate-100 px-2 py-2 text-center text-sm font-medium text-slate-700 tabular-nums">{hoursOf(emp.id)}g</div>
            </div>
          ))}

          {/* Tong hop theo ngay */}
          {employees.length > 0 && (
            <>
              <div className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Số người / ca</div>
              {dayTotals.map((counts, i) => (
                <div key={days[i]} className="border-l border-slate-200 bg-slate-50 px-1.5 py-1.5">
                  {counts.size === 0 ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    [...counts.entries()].map(([sid, n]) => {
                      const s = shiftById.get(sid);
                      return (
                        <span key={sid} className="mr-1 mb-0.5 inline-flex items-center gap-1 text-xs text-slate-600" title={s?.name}>
                          <span className="h-2 w-2 rounded-full" style={{ background: s?.color }} />
                          {n}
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
