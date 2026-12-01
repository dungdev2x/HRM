'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/client-api';
import { TASK_STATUS_COLORS, TASK_STATUS_LABELS, TASK_STATUSES, type TaskChecklistItem, type TaskComment, type TaskPermissions, type TaskStatus } from '@/types/task';

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(call: () => ReturnType<typeof apiRequest>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const res = await call();
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return false;
    }
    router.refresh();
    return true;
  }
  return { busy, error, run };
}

/** Thanh trang thai + nut hanh dong theo vai tro (gui nghiem thu / nghiem thu dat / tra lai) */
export function TaskStatusControl({ taskId, status, permissions }: { taskId: number; status: TaskStatus; permissions: TaskPermissions }) {
  const { busy, error, run } = useAction();
  const move = (s: TaskStatus) => run(() => apiRequest(`/api/tasks/${taskId}/move`, 'POST', { status: s }));
  const idx = TASK_STATUSES.indexOf(status);

  return (
    <div className="card p-4" data-tour="task-status">
      <ol className="grid grid-cols-4 gap-1.5">
        {TASK_STATUSES.map((s, i) => {
          const active = s === status;
          const passed = i < idx;
          const allowed = permissions.can_change_status && !active && (s !== 'done' || permissions.can_accept) && (status !== 'done' || permissions.can_accept);
          return (
            <li key={s}>
              <button
                type="button"
                disabled={!allowed || busy}
                onClick={() => void move(s)}
                title={!allowed && s === 'done' && !active ? 'Cần người giao việc / trưởng phòng nghiệm thu' : `Chuyển sang ${TASK_STATUS_LABELS[s]}`}
                className={`flex w-full flex-col items-start gap-1.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition disabled:cursor-default ${
                  active ? 'border-transparent text-white shadow-sm' : allowed ? 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50' : 'border-slate-200 text-slate-400'
                }`}
                style={active ? { background: TASK_STATUS_COLORS[s] } : undefined}
              >
                <span className={`h-1 w-full rounded-full ${active ? 'bg-white/60' : ''}`} style={!active ? { background: passed ? TASK_STATUS_COLORS[s] : 'var(--color-slate-200)' } : undefined} />
                {TASK_STATUS_LABELS[s]}
              </button>
            </li>
          );
        })}
      </ol>

      {/* Hanh dong goi y */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {status === 'todo' && permissions.can_change_status && (
          <button type="button" disabled={busy} onClick={() => void move('in_progress')} className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
            Bắt đầu thực hiện
          </button>
        )}
        {status === 'in_progress' && permissions.can_change_status && (
          <button type="button" disabled={busy} onClick={() => void move('review')} className="rounded-md bg-amber-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-60">
            Gửi nghiệm thu
          </button>
        )}
        {status === 'review' && permissions.can_accept && (
          <>
            <button type="button" disabled={busy} onClick={() => void move('done')} className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
              ✓ Nghiệm thu đạt
            </button>
            <button type="button" disabled={busy} onClick={() => void move('in_progress')} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60">
              Trả lại để làm tiếp
            </button>
          </>
        )}
        {status === 'review' && !permissions.can_accept && <p className="text-xs text-slate-500">Đang chờ người giao việc nghiệm thu.</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}

/** Checklist viec con */
export function TaskChecklist({ taskId, items, canWork }: { taskId: number; items: TaskChecklistItem[]; canWork: boolean }) {
  const { busy, error, run } = useAction();
  const [text, setText] = useState('');
  const done = items.filter((i) => i.is_done).length;
  const pct = items.length ? Math.round((done * 100) / items.length) : 0;

  async function add(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!text.trim()) return;
    if (await run(() => apiRequest(`/api/tasks/${taskId}/checklist`, 'POST', { content: text.trim() }))) setText('');
  }

  return (
    <section className="card" data-tour="task-checklist">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <h2 className="text-base font-semibold text-slate-800">Checklist</h2>
        {items.length > 0 && (
          <span className="text-xs text-slate-500 tabular-nums">
            {done}/{items.length} · {pct}%
          </span>
        )}
      </header>
      <div className="p-5">
        {items.length > 0 && (
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}
        <ul className="space-y-1">
          {items.map((i) => (
            <li key={i.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-slate-50">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-600"
                checked={i.is_done}
                disabled={!canWork || busy}
                onChange={(e) => void run(() => apiRequest(`/api/tasks/${taskId}/checklist/${i.id}`, 'PUT', { is_done: e.target.checked }))}
                aria-label={i.content}
              />
              <span className={`flex-1 text-sm ${i.is_done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{i.content}</span>
              {canWork && (
                <button
                  type="button"
                  onClick={() => void run(() => apiRequest(`/api/tasks/${taskId}/checklist/${i.id}`, 'DELETE'))}
                  className="rounded px-1.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-600 focus:opacity-100"
                  aria-label={`Xóa ${i.content}`}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
          {items.length === 0 && <li className="px-2 text-sm text-slate-400">Chưa có mục nào. Chia nhỏ công việc để theo dõi tiến độ.</li>}
        </ul>
        {canWork && (
          <form onSubmit={add} className="mt-3 flex gap-2">
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Thêm mục mới..." maxLength={255} />
            <button type="submit" disabled={busy || !text.trim()} className="shrink-0 rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              Thêm
            </button>
          </form>
        )}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    </section>
  );
}

function initials(name: string | null): string {
  if (!name) return '?';
  const p = name.trim().split(/\s+/);
  return p[p.length - 1].charAt(0).toUpperCase();
}

/** Binh luan */
export function TaskComments({ taskId, comments }: { taskId: number; comments: TaskComment[] }) {
  const { busy, error, run } = useAction();
  const [text, setText] = useState('');

  async function send(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!text.trim()) return;
    if (await run(() => apiRequest(`/api/tasks/${taskId}/comments`, 'POST', { content: text.trim() }))) setText('');
  }

  return (
    <section className="card" data-tour="task-comments">
      <header className="border-b border-slate-200 px-5 py-3">
        <h2 className="text-base font-semibold text-slate-800">Trao đổi ({comments.length})</h2>
      </header>
      <div className="p-5">
        <ul className="space-y-4">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{initials(c.user_name)}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-500">
                  <strong className="font-medium text-slate-800">{c.user_name ?? 'Người dùng'}</strong> · {c.created_at.slice(11, 16)} {c.created_at.slice(8, 10)}/{c.created_at.slice(5, 7)}
                </p>
                <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-sm whitespace-pre-line text-slate-700">{c.content}</p>
              </div>
            </li>
          ))}
          {comments.length === 0 && <li className="text-sm text-slate-400">Chưa có trao đổi nào.</li>}
        </ul>
        <form onSubmit={send} className="mt-4 space-y-2">
          <textarea className="input min-h-20" value={text} onChange={(e) => setText(e.target.value)} placeholder="Viết bình luận, cập nhật tiến độ, đính kèm link..." maxLength={5000} />
          <div className="flex items-center justify-between gap-3">
            {error ? <p className="text-sm text-red-600">{error}</p> : <span className="text-xs text-slate-400">Người giao việc và người thực hiện sẽ nhận thông báo</span>}
            <button type="submit" disabled={busy || !text.trim()} className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              Gửi
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
