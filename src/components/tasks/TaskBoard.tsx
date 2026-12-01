'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useTouchDrag } from '@/components/dnd/useTouchDrag';
import { apiRequest } from '@/lib/client-api';
import { TASK_STATUS_COLORS, TASK_STATUS_LABELS, TASK_STATUSES, type TaskCard, type TaskStatus } from '@/types/task';
import { DueLabel, PersonAvatar, PriorityBadge } from './TaskBits';

const DRAG_MIME = 'application/x-hrm-task';

/** Goi y cho tung cot */
const COLUMN_HINT: Record<TaskStatus, string> = {
  todo: 'Việc mới được giao',
  in_progress: 'Đang làm',
  review: 'Chờ người giao việc kiểm tra',
  done: 'Đã nghiệm thu (60 ngày gần đây)',
};

type Columns = Record<TaskStatus, TaskCard[]>;

function group(cards: TaskCard[]): Columns {
  const cols: Columns = { todo: [], in_progress: [], review: [], done: [] };
  for (const c of cards) cols[c.status].push(c);
  return cols;
}

/**
 * Bang kanban 4 cot. Keo the giua cac cot de doi trang thai (chuot: keo-tha; dien thoai: giu roi keo).
 * Chuyen sang "Hoan thanh" chi danh cho nguoi giao viec / truong phong / quan tri (nghiem thu).
 */
export function TaskBoard({ cards, showAssignee = true }: { cards: TaskCard[]; showAssignee?: boolean }) {
  const router = useRouter();
  const [cols, setCols] = useState<Columns>(() => group(cards));
  const [over, setOver] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => setCols(group(cards)), [cards]);

  const byId = useMemo(() => {
    const m = new Map<number, TaskCard>();
    for (const s of TASK_STATUSES) for (const c of cols[s]) m.set(c.id, c);
    return m;
  }, [cols]);

  function flash(type: 'ok' | 'error', text: string): void {
    setToast({ type, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }

  /** Tha the `id` vao cot `status`, truoc the `beforeId` (null = cuoi cot) */
  async function move(id: number, status: TaskStatus, beforeId: number | null): Promise<void> {
    setOver(null);
    const card = byId.get(id);
    if (!card || id === beforeId) return;
    if (!card.can_change_status) return flash('error', 'Bạn không có quyền cập nhật công việc này');
    if (status === 'done' && card.status !== 'done' && !card.can_accept) {
      return flash('error', 'Cần người giao việc / trưởng phòng nghiệm thu. Hãy chuyển sang cột "Nghiệm thu".');
    }
    const before = cols;
    const next: Columns = { todo: [...cols.todo], in_progress: [...cols.in_progress], review: [...cols.review], done: [...cols.done] };
    next[card.status] = next[card.status].filter((c) => c.id !== id);
    const target = next[status];
    const idx = beforeId === null ? target.length : Math.max(0, target.findIndex((c) => c.id === beforeId));
    target.splice(idx === -1 ? target.length : idx, 0, { ...card, status, progress: status === 'done' ? 100 : card.progress });
    setCols(next);
    const res = await apiRequest(`/api/tasks/${id}/move`, 'POST', { status, order: target.map((c) => c.id) });
    if (!res.success) {
      setCols(before);
      flash('error', res.error);
      return;
    }
    if (card.status !== status) flash('ok', res.message ?? 'Đã cập nhật');
    router.refresh();
  }

  const touchDrag = useTouchDrag<number>({
    onDrop: (id, dropId) => {
      if (dropId.startsWith('card:')) {
        const [, status, before] = dropId.split(':');
        void move(id, status as TaskStatus, Number(before));
      } else if (dropId.startsWith('col:')) void move(id, dropId.slice(4) as TaskStatus, null);
    },
    onHover: setOver,
  });

  const dragStart = (e: DragEvent<HTMLElement>, id: number): void => {
    e.dataTransfer.setData(DRAG_MIME, String(id));
    e.dataTransfer.effectAllowed = 'move';
  };
  const allowDrop = (e: DragEvent<HTMLElement>, dropId: string): void => {
    if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
    e.preventDefault();
    e.stopPropagation();
    if (over !== dropId) setOver(dropId);
  };
  const dropOn = (e: DragEvent<HTMLElement>, status: TaskStatus, beforeId: number | null): void => {
    e.preventDefault();
    e.stopPropagation();
    const id = Number(e.dataTransfer.getData(DRAG_MIME));
    if (id) void move(id, status, beforeId);
  };

  return (
    <div className="relative">
      <div className="scrollbar-hover -mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-3" data-tour="task-board">
        {TASK_STATUSES.map((status) => {
          const list = cols[status];
          const colId = `col:${status}`;
          return (
            <section
              key={status}
              data-drop-id={colId}
              onDragOver={(e) => allowDrop(e, colId)}
              onDragLeave={() => setOver((o) => (o === colId ? null : o))}
              onDrop={(e) => dropOn(e, status, null)}
              className={`flex w-[290px] min-w-[290px] shrink-0 snap-start flex-col rounded-xl border bg-slate-100/70 transition lg:w-auto lg:min-w-0 lg:flex-1 ${
                over === colId ? 'border-brand-400 bg-brand-50/60' : 'border-slate-200'
              }`}
              aria-label={TASK_STATUS_LABELS[status]}
            >
              <header className="flex items-center gap-2 px-3 pt-3 pb-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: TASK_STATUS_COLORS[status] }} />
                <h3 className="text-sm font-semibold text-slate-800">{TASK_STATUS_LABELS[status]}</h3>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">{list.length}</span>
              </header>
              <p className="px-3 pb-2 text-[11px] text-slate-400">{COLUMN_HINT[status]}</p>
              <div className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-3">
                {list.map((c) => {
                  const dropId = `card:${status}:${c.id}`;
                  const draggable = c.can_change_status;
                  return (
                    <div
                      key={c.id}
                      data-drop-id={dropId}
                      draggable={draggable}
                      onDragStart={(e) => dragStart(e, c.id)}
                      onPointerDown={draggable ? touchDrag(c.id, c.title) : undefined}
                      onDragOver={(e) => allowDrop(e, dropId)}
                      onDrop={(e) => dropOn(e, status, c.id)}
                      className={`group rounded-lg border bg-white shadow-xs transition hover:border-slate-300 hover:shadow-md ${
                        over === dropId ? 'border-t-2 border-t-brand-500' : 'border-slate-200'
                      } ${draggable ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
                    >
                      <Link href={`/tasks/${c.id}`} draggable={false} className="block p-3 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-lg">
                        <div className="flex items-start justify-between gap-2">
                          <PriorityBadge priority={c.priority} />
                          <span className="text-[11px] text-slate-400 tabular-nums">#{c.id}</span>
                        </div>
                        <p className={`mt-2 line-clamp-2 text-sm font-medium ${c.status === 'done' ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-800'}`}>
                          {c.title}
                        </p>
                        {c.progress > 0 && c.status !== 'done' && (
                          <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100" title={`Tiến độ ${c.progress}%`}>
                            <div className="h-full rounded-full" style={{ width: `${c.progress}%`, background: TASK_STATUS_COLORS[c.status] }} />
                          </div>
                        )}
                        <div className="mt-2.5 flex items-center gap-3 text-[11px] text-slate-500">
                          <DueLabel due={c.due_date} status={c.status} />
                          {Number(c.checklist_total) > 0 && (
                            <span className="inline-flex items-center gap-1" title="Checklist">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3" aria-hidden="true">
                                <path d="M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
                              </svg>
                              {c.checklist_done}/{c.checklist_total}
                            </span>
                          )}
                          {Number(c.comment_count) > 0 && (
                            <span className="inline-flex items-center gap-1" title="Bình luận">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3" aria-hidden="true">
                                <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" />
                              </svg>
                              {c.comment_count}
                            </span>
                          )}
                          {showAssignee && (
                            <span className="ml-auto">
                              <PersonAvatar name={c.assignee_name} url={c.assignee_avatar} size={22} />
                            </span>
                          )}
                        </div>
                      </Link>
                    </div>
                  );
                })}
                {list.length === 0 && (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-300 py-6 text-xs text-slate-400">Kéo công việc vào đây</div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {toast && (
        <div
          role="status"
          className={`fixed right-4 bottom-4 z-50 max-w-sm rounded-lg px-4 py-2 text-sm text-white shadow-lg ${toast.type === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
