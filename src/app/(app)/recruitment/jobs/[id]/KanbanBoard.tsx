'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { useTouchDrag } from '@/components/dnd/useTouchDrag';
import { EntityForm, type FormSection } from '@/components/ui/EntityForm';
import { apiRequest } from '@/lib/client-api';
import { formatCurrency, formatDate } from '@/lib/format';
import { CANDIDATE_STAGE_LABELS, CANDIDATE_STAGES, type CandidateStage } from '@/types';

/** The ung vien tren bang (du lieu tuan tu hoa tu server) */
export interface KanbanCandidate {
  id: number;
  full_name: string;
  stage: CandidateStage;
  rating: number | null;
  source_label: string;
  applied_at: string;
  interview_count: number;
  expected_salary: number | null;
}

export interface KanbanBoardProps {
  candidates: KanbanCandidate[];
  canManage: boolean;
  /** Form tuyen dung (giong trang ung vien) - mo khi tha the vao cot "Đã tuyển" */
  hireSections: FormSection[];
  defaultSalary: number | null;
  today: string;
}

type SortKey = 'rating' | 'applied_desc' | 'applied_asc';

const COLUMN_ACCENT: Record<CandidateStage, string> = {
  applied: 'border-t-slate-400',
  screening: 'border-t-amber-400',
  interview: 'border-t-blue-500',
  offer: 'border-t-violet-500',
  hired: 'border-t-emerald-500',
  rejected: 'border-t-red-400',
};

const DRAG_MIME = 'application/x-hrm-candidate';

interface Toast {
  id: number;
  type: 'ok' | 'error';
  text: string;
}

/**
 * Bang Kanban ung vien: keo-tha the giua cac giai doan.
 * - Chuot: HTML5 drag & drop. Cam ung: giu tay vao tay keo (⠿) roi keo.
 * - Ban phim: chon the (Enter/Space) -> mui ten trai/phai chon cot -> Enter de tha, Esc de huy.
 * - Moi the co menu "Chuyển sang…" cho truy cap khong can keo.
 * - Tha vao "Đã tuyển" mo form tuyen dung (tao ho so nhan vien) thay vi doi giai doan truc tiep.
 */
export function KanbanBoard({ candidates, canManage, hireSections, defaultSalary, today }: KanbanBoardProps) {
  const router = useRouter();
  const [items, setItems] = useState<KanbanCandidate[]>(candidates);
  const [sort, setSort] = useState<SortKey>('rating');
  const [filter, setFilter] = useState('');
  const [dragOver, setDragOver] = useState<CandidateStage | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [picked, setPicked] = useState<{ id: number; target: CandidateStage } | null>(null);
  const [hiring, setHiring] = useState<KanbanCandidate | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);

  // Dong bo khi server tra du lieu moi (router.refresh)
  useEffect(() => setItems(candidates), [candidates]);

  function toast(type: Toast['type'], text: string): void {
    const id = ++toastSeq.current;
    setToasts((t) => [...t, { id, type, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }

  async function move(id: number, stage: CandidateStage): Promise<void> {
    const card = items.find((c) => c.id === id);
    if (!card || card.stage === stage || !canManage) return;
    if (card.stage === 'hired') {
      toast('error', 'Ứng viên đã được tuyển, không thể đổi giai đoạn');
      return;
    }
    if (stage === 'hired') {
      setHiring(card);
      return;
    }
    const previous = card.stage;
    setItems((list) => list.map((c) => (c.id === id ? { ...c, stage } : c)));
    const res = await apiRequest(`/api/candidates/${id}/stage`, 'POST', { stage });
    if (!res.success) {
      setItems((list) => list.map((c) => (c.id === id ? { ...c, stage: previous } : c)));
      toast('error', res.error);
      return;
    }
    toast('ok', `${card.full_name} → ${CANDIDATE_STAGE_LABELS[stage]}`);
    router.refresh();
  }

  const touchDrag = useTouchDrag<number>({
    onDrop: (id, dropId) => {
      setDraggingId(null);
      if ((CANDIDATE_STAGES as readonly string[]).includes(dropId)) void move(id, dropId as CandidateStage);
    },
    onHover: (dropId) => setDragOver(dropId && (CANDIDATE_STAGES as readonly string[]).includes(dropId) ? (dropId as CandidateStage) : null),
  });

  const visible = useMemo(() => {
    const term = filter.trim().toLowerCase();
    const list = term ? items.filter((c) => c.full_name.toLowerCase().includes(term)) : items;
    const sorted = [...list].sort((a, b) => {
      if (sort === 'rating') return (b.rating ?? -1) - (a.rating ?? -1) || b.applied_at.localeCompare(a.applied_at);
      return sort === 'applied_desc' ? b.applied_at.localeCompare(a.applied_at) : a.applied_at.localeCompare(b.applied_at);
    });
    const byStage = new Map<CandidateStage, KanbanCandidate[]>(CANDIDATE_STAGES.map((s) => [s, []]));
    for (const c of sorted) byStage.get(c.stage)?.push(c);
    return byStage;
  }, [items, sort, filter]);

  /* ---- HTML5 drag & drop (chuot) ---- */
  function onDragStart(e: DragEvent<HTMLElement>, id: number): void {
    e.dataTransfer.setData(DRAG_MIME, String(id));
    e.dataTransfer.setData('text/plain', String(id));
    e.dataTransfer.effectAllowed = 'move';
    setDraggingId(id);
  }
  function onDrop(e: DragEvent<HTMLElement>, stage: CandidateStage): void {
    e.preventDefault();
    setDragOver(null);
    setDraggingId(null);
    const id = Number(e.dataTransfer.getData(DRAG_MIME) || e.dataTransfer.getData('text/plain'));
    if (id) void move(id, stage);
  }

  /* ---- Ban phim ---- */
  function onCardKey(e: KeyboardEvent<HTMLElement>, card: KanbanCandidate): void {
    if (!canManage || card.stage === 'hired') return;
    const idx = (s: CandidateStage): number => CANDIDATE_STAGES.indexOf(s);
    if (!picked || picked.id !== card.id) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setPicked({ id: card.id, target: card.stage });
      }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = Math.max(0, Math.min(CANDIDATE_STAGES.length - 1, idx(picked.target) + (e.key === 'ArrowRight' ? 1 : -1)));
      setPicked({ id: card.id, target: CANDIDATE_STAGES[next] });
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = picked.target;
      setPicked(null);
      void move(card.id, target);
    } else if (e.key === 'Escape') {
      setPicked(null);
    }
  }

  const total = items.length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-base font-semibold text-slate-800">Quy trình ứng viên ({total})</h2>
        <input
          className="input max-w-56 py-1.5"
          placeholder="Lọc theo tên ứng viên..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Lọc theo tên ứng viên"
        />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Sắp xếp
          <select className="input w-auto py-1.5" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="rating">Đánh giá cao trước</option>
            <option value="applied_desc">Ứng tuyển mới nhất</option>
            <option value="applied_asc">Ứng tuyển cũ nhất</option>
          </select>
        </label>
      </div>
      {canManage && (
        <p className="mb-3 text-xs text-slate-500">
          Kéo thẻ sang cột khác để chuyển giai đoạn (trên điện thoại: giữ biểu tượng ⠿ rồi kéo). Bàn phím: chọn thẻ, nhấn Enter, dùng ← → để chọn
          cột rồi Enter. Thả vào “Đã tuyển” sẽ mở form tạo hồ sơ nhân viên.
        </p>
      )}
      {picked && (
        <p className="mb-3 rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-700" role="status" aria-live="polite">
          Đang chuyển ứng viên — cột đích: <strong>{CANDIDATE_STAGE_LABELS[picked.target]}</strong>. Nhấn Enter để thả, Esc để hủy.
        </p>
      )}

      <div className="flex gap-3 overflow-x-auto pb-3" data-tour="kanban-board">
        {CANDIDATE_STAGES.map((stage) => {
          const list = visible.get(stage) ?? [];
          const isTarget = dragOver === stage || picked?.target === stage;
          return (
            <section
              key={stage}
              data-tour="kanban-column"
              data-drop-id={stage}
              aria-label={`${CANDIDATE_STAGE_LABELS[stage]}: ${list.length} ứng viên`}
              onDragOver={(e) => {
                if (!canManage) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOver !== stage) setDragOver(stage);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver((s) => (s === stage ? null : s));
              }}
              onDrop={(e) => onDrop(e, stage)}
              className={`flex w-64 shrink-0 flex-col rounded-lg border border-t-4 bg-slate-50 transition-colors ${COLUMN_ACCENT[stage]} ${
                isTarget ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200'
              }`}
            >
              <header className="flex items-center justify-between px-3 py-2">
                <span className="text-sm font-semibold text-slate-700">{CANDIDATE_STAGE_LABELS[stage]}</span>
                <span className="rounded-full bg-white px-2 text-xs text-slate-500">{list.length}</span>
              </header>
              <div className="min-h-24 flex-1 space-y-2 px-2 pb-3">
                {list.length === 0 && (
                  <p className="rounded-md border border-dashed border-slate-300 px-2 py-4 text-center text-xs text-slate-400">
                    {canManage ? 'Thả ứng viên vào đây' : 'Trống'}
                  </p>
                )}
                {list.map((c) => {
                  const draggable = canManage && c.stage !== 'hired';
                  const isPicked = picked?.id === c.id;
                  return (
                    <article
                      key={c.id}
                      draggable={draggable}
                      tabIndex={draggable ? 0 : undefined}
                      aria-grabbed={draggable ? isPicked : undefined}
                      onDragStart={(e) => onDragStart(e, c.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOver(null);
                      }}
                      onKeyDown={(e) => onCardKey(e, c)}
                      className={`group rounded-md border bg-white p-2.5 shadow-sm transition ${
                        draggable ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${draggingId === c.id ? 'opacity-40' : ''} ${isPicked ? 'border-brand-500 ring-2 ring-brand-200' : 'border-slate-200'}`}
                    >
                      <div className="flex items-start gap-2">
                        {draggable && (
                          <span
                            onPointerDown={touchDrag(c.id, c.full_name)}
                            className="-ml-1 cursor-grab touch-none px-1 text-slate-300 select-none group-hover:text-slate-400"
                            aria-hidden="true"
                            title="Kéo để chuyển giai đoạn"
                          >
                            ⠿
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <Link href={`/recruitment/candidates/${c.id}`} className="block truncate text-sm font-medium text-brand-700 hover:underline">
                            {c.full_name}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {c.source_label} · {formatDate(c.applied_at)}
                          </p>
                          {c.rating !== null && (
                            <p className="text-xs text-amber-500" aria-label={`Đánh giá ${c.rating}/5`}>
                              {'★'.repeat(c.rating)}
                              {'☆'.repeat(5 - c.rating)}
                            </p>
                          )}
                          <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
                            {c.interview_count > 0 && <span>{c.interview_count} lượt PV</span>}
                            {c.expected_salary !== null && <span>Mong muốn {formatCurrency(c.expected_salary)}</span>}
                          </p>
                        </div>
                      </div>
                      {draggable && (
                        <label className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                          <span className="sr-only">Chuyển sang giai đoạn</span>
                          <select
                            className="w-full rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-600"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) void move(c.id, e.target.value as CandidateStage);
                            }}
                          >
                            <option value="">Chuyển sang…</option>
                            {CANDIDATE_STAGES.filter((s) => s !== c.stage).map((s) => (
                              <option key={s} value={s}>
                                {CANDIDATE_STAGE_LABELS[s]}
                                {s === 'hired' ? ' (mở form tuyển)' : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Form tuyen dung khi tha vao cot "Da tuyen" */}
      <Dialog open={hiring !== null} onClose={() => setHiring(null)} className="relative z-50">
        <DialogBackdrop transition className="fixed inset-0 bg-slate-900/40 transition-opacity duration-150 data-closed:opacity-0" />
        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-start justify-center p-4 sm:items-center">
            <DialogPanel transition className="w-full max-w-2xl rounded-xl bg-white shadow-xl transition duration-150 data-closed:scale-95 data-closed:opacity-0">
              <div className="border-b border-slate-200 px-6 py-4">
                <DialogTitle className="text-base font-semibold text-slate-900">Tuyển dụng ứng viên: {hiring?.full_name}</DialogTitle>
                <p className="mt-0.5 text-sm text-slate-500">
                  Tạo hồ sơ nhân viên (trạng thái thử việc). Phòng ban / chức vụ bỏ trống sẽ lấy theo tin tuyển dụng.
                </p>
              </div>
              <div className="px-6 py-5">
                {hiring && (
                  <EntityForm
                    key={hiring.id}
                    sections={hireSections}
                    initialValues={{ hire_date: today, base_salary: hiring.expected_salary ?? defaultSalary, probation_days: 60 }}
                    endpoint={`/api/candidates/${hiring.id}/hire`}
                    method="POST"
                    redirectTo="/employees/:id"
                    submitLabel="Tuyển & tạo hồ sơ nhân viên"
                    onCancel={() => setHiring(null)}
                  />
                )}
              </div>
            </DialogPanel>
          </div>
        </div>
      </Dialog>

      {/* Thong bao nho */}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 space-y-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-md px-4 py-2 text-sm shadow-lg ${t.type === 'ok' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
