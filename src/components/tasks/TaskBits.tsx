import type { FormSection } from '@/components/ui/EntityForm';
import type { SelectOption } from '@/types';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_COLORS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_COLORS,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
} from '@/types/task';

/** Nhan do uu tien */
export function PriorityBadge({ priority, compact = false }: { priority: TaskPriority; compact?: boolean }) {
  const color = TASK_PRIORITY_COLORS[priority];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
      style={{ background: `${color}1f`, color }}
      title={`Ưu tiên: ${TASK_PRIORITY_LABELS[priority]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {compact ? null : TASK_PRIORITY_LABELS[priority]}
    </span>
  );
}

/** Nhan trang thai */
export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const color = TASK_STATUS_COLORS[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: `${color}1f`, color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}

const AVATAR_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#ef4444', '#14b8a6'];

/** Anh dai dien / chu cai dau ten */
export function PersonAvatar({ name, url, size = 24 }: { name: string | null; url?: string | null; size?: number }) {
  if (!name) {
    return (
      <span className="inline-flex items-center justify-center rounded-full border border-dashed border-slate-300 text-[10px] text-slate-400" style={{ width: size, height: size }} title="Chưa giao">
        ?
      </span>
    );
  }
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} title={name} className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  const parts = name.trim().split(/\s+/);
  const initials = ((parts.length > 1 ? parts[parts.length - 2].charAt(0) : '') + parts[parts.length - 1].charAt(0)).toUpperCase();
  const color = AVATAR_COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: color, fontSize: Math.max(9, size * 0.38) }}
      title={name}
    >
      {initials}
    </span>
  );
}

/** Han hoan thanh: do neu qua han, cam neu con <= 2 ngay */
export function DueLabel({ due, status }: { due: string | null; status: TaskStatus }) {
  if (!due) return null;
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  today.setHours(0, 0, 0, 0);
  const d = new Date(`${due.slice(0, 10)}T00:00:00`);
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  const done = status === 'done';
  const tone = done ? 'text-slate-500' : days < 0 ? 'text-red-600' : days <= 2 ? 'text-amber-700' : 'text-slate-500';
  const text = done ? due.slice(8, 10) + '/' + due.slice(5, 7) : days < 0 ? `Quá hạn ${-days} ngày` : days === 0 ? 'Hôm nay' : days === 1 ? 'Ngày mai' : `${due.slice(8, 10)}/${due.slice(5, 7)}`;
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${tone}`} title={`Hạn: ${due.split('-').reverse().join('/')}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3" aria-hidden="true">
        <path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
      </svg>
      {text}
    </span>
  );
}

/** Cau hinh form tao / sua cong viec */
export function taskFormSections(assignees: SelectOption[]): FormSection[] {
  return [
    {
      fields: [
        { name: 'title', label: 'Tên công việc', type: 'text', required: true, colSpan: 2, placeholder: 'VD: Hoàn thiện báo cáo nhân sự quý 4' },
        { name: 'description', label: 'Mô tả', type: 'textarea', colSpan: 2, rows: 4, placeholder: 'Mục tiêu, yêu cầu, tiêu chí nghiệm thu...' },
        {
          name: 'assignee_id',
          label: 'Người thực hiện',
          type: 'select',
          options: assignees,
          helpText: 'Để trống = giao cho chính bạn',
        },
        { name: 'priority', label: 'Độ ưu tiên', type: 'select', required: true, options: TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] })) },
        { name: 'start_date', label: 'Ngày bắt đầu', type: 'date' },
        { name: 'due_date', label: 'Hạn hoàn thành', type: 'date' },
        { name: 'progress', label: 'Tiến độ (%)', type: 'number', min: 0, max: 100, step: 5, helpText: 'Tự tính theo checklist nếu có' },
      ],
    },
  ];
}
