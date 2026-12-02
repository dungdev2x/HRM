import { StatusBadge, type BadgeTone } from '@/components/ui/Badge';
import type { FormSection } from '@/components/ui/EntityForm';
import type { SelectOption } from '@/types';
import {
  PROCESS_ASSIGNEE_TYPE_LABELS,
  PROCESS_CATEGORY_COLORS,
  PROCESS_CATEGORY_LABELS,
  PROCESS_INSTANCE_STATUS_LABELS,
  PROCESS_STEP_STATUS_LABELS,
  type ProcessAssigneeType,
  type ProcessCategory,
  type ProcessInstanceStatus,
  type ProcessStepStatus,
} from '@/types/process';

export const INSTANCE_STATUS_TONES: Partial<Record<ProcessInstanceStatus, BadgeTone>> = {
  in_progress: 'blue',
  completed: 'green',
  rejected: 'red',
  cancelled: 'gray',
};

export const STEP_STATUS_TONES: Partial<Record<ProcessStepStatus, BadgeTone>> = {
  pending: 'gray',
  in_progress: 'blue',
  done: 'green',
  skipped: 'orange',
  rejected: 'red',
};

export function ProcessStatusBadge({ status }: { status: ProcessInstanceStatus }) {
  return <StatusBadge value={status} labels={PROCESS_INSTANCE_STATUS_LABELS} tones={INSTANCE_STATUS_TONES} />;
}

export function StepStatusBadge({ status }: { status: ProcessStepStatus }) {
  return <StatusBadge value={status} labels={PROCESS_STEP_STATUS_LABELS} tones={STEP_STATUS_TONES} />;
}

/** Mau nhan dien quy trinh: mau rieng hoac theo nhom */
export function processColor(category: ProcessCategory, color?: string | null): string {
  return color || PROCESS_CATEGORY_COLORS[category] || PROCESS_CATEGORY_COLORS.other;
}

/** Nhan nhom quy trinh (cham mau + ten nhom) */
export function CategoryBadge({ category, color }: { category: ProcessCategory; color?: string | null }) {
  const c = processColor(category, color);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: `${c}1f`, color: c }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {PROCESS_CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

/** Mo ta nguoi phu trach cua 1 buoc trong mau */
export function assigneeText(s: { assignee_type: ProcessAssigneeType; role_name?: string | null; assignee_role?: string | null; user_name?: string | null }): string {
  if (s.assignee_type === 'role') return s.role_name ?? s.assignee_role ?? 'Vai trò';
  if (s.assignee_type === 'user') return s.user_name ?? 'Người dùng đã xóa';
  return PROCESS_ASSIGNEE_TYPE_LABELS[s.assignee_type];
}

/** Han xu ly: do neu qua han, cam neu con <= 1 ngay (chi voi buoc / phieu dang chay) */
export function DueText({ due, active }: { due: string | null; active: boolean }) {
  if (!due) return <span className="text-slate-400">—</span>;
  const text = due.slice(0, 10).split('-').reverse().join('/');
  if (!active) return <span className="text-slate-500">{text}</span>;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const days = Math.round((Date.parse(`${due.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (days < 0) return <span className="font-medium text-red-600">{text} · quá hạn {-days} ngày</span>;
  if (days <= 1) return <span className="font-medium text-amber-700">{text} · {days === 0 ? 'hôm nay' : 'ngày mai'}</span>;
  return <span className="text-slate-600">{text}</span>;
}

/** Form khoi tao phieu quy trinh */
export function startFormSections(templates: SelectOption[], employees: SelectOption[], withTemplate = true): FormSection[] {
  return [
    {
      fields: [
        ...(withTemplate
          ? [{ name: 'template_id', label: 'Mẫu quy trình', type: 'select' as const, required: true, options: templates, colSpan: 2 as const }]
          : []),
        {
          name: 'title',
          label: 'Tiêu đề phiếu',
          type: 'text',
          colSpan: 2,
          placeholder: 'Để trống: tự đặt theo tên quy trình và nhân viên liên quan',
        },
        {
          name: 'subject_employee_id',
          label: 'Nhân viên liên quan',
          type: 'select',
          options: employees,
          colSpan: 2,
          helpText: 'Dùng để xác định quản lý trực tiếp / trưởng phòng phụ trách các bước',
        },
        { name: 'note', label: 'Ghi chú', type: 'textarea', rows: 3, colSpan: 2, placeholder: 'Thông tin bổ sung cho người xử lý' },
      ],
    },
  ];
}
