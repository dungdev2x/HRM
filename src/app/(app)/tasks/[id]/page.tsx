import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { DueLabel, PersonAvatar, PriorityBadge, TaskStatusBadge, taskFormSections } from '@/components/tasks/TaskBits';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { getTaskDetail, taskAssigneeOptions } from '@/services/task.service';
import { TASK_STATUS_COLORS } from '@/types/task';
import { TaskChecklist, TaskComments, TaskStatusControl } from './TaskWorkPanel';

export const metadata = { title: 'Chi tiết công việc' };

const ACTIVITY_ICON: Record<string, string> = {
  created: '＋',
  updated: '✎',
  status: '⇄',
  assigned: '👤',
};

export default async function TaskDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('tasks');
  const { id } = await params;
  const t = await findOr404(getTaskDetail(Number(id), user));
  const assignees = t.permissions.can_edit ? await taskAssigneeOptions(user) : [];
  // Nguoi thuc hien hien tai co the nam ngoai danh sach (vd giao boi quan tri) -> van hien trong o chon
  if (t.assignee_id && !assignees.some((a) => Number(a.value) === t.assignee_id) && t.assignee_name) {
    assignees.unshift({ value: t.assignee_id, label: t.assignee_name });
  }

  return (
    <>
      <PageHeader
        title={t.title}
        description={`#${t.id} · tạo ${formatDateTime(t.created_at)}`}
        breadcrumbs={[{ label: 'Công việc', href: '/tasks' }, { label: `#${t.id}` }]}
        actions={
          <ActionMenu
            variant="button"
            label="Thao tác"
            items={[
              t.permissions.can_edit && {
                kind: 'modal',
                label: 'Chỉnh sửa',
                icon: 'edit',
                form: {
                  title: 'Sửa công việc',
                  sections: taskFormSections(assignees),
                  initialValues: {
                    title: t.title,
                    description: t.description,
                    priority: t.priority,
                    assignee_id: t.assignee_id,
                    start_date: t.start_date,
                    due_date: t.due_date,
                    progress: t.progress,
                  },
                  endpoint: `/api/tasks/${t.id}`,
                  method: 'PUT',
                  submitLabel: 'Lưu thay đổi',
                },
              },
              { kind: 'separator' },
              t.permissions.can_delete && {
                kind: 'delete',
                endpoint: `/api/tasks/${t.id}`,
                redirectTo: '/tasks',
                confirmTitle: 'Xóa công việc',
                confirmMessage: `Công việc “${t.title}” cùng danh sách kiểm tra, bình luận và lịch sử hoạt động sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <TaskStatusControl taskId={t.id} status={t.status} permissions={t.permissions} />
          <Card title="Mô tả">
            {t.description ? (
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700">{t.description}</p>
            ) : (
              <p className="text-sm text-slate-400">Chưa có mô tả.</p>
            )}
          </Card>
          <TaskChecklist taskId={t.id} items={t.checklist} canWork={t.permissions.can_change_status} />
          <TaskComments taskId={t.id} comments={t.comments} />
        </div>

        <div className="space-y-6">
          <Card title="Thông tin">
            <dl className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Trạng thái</dt>
                <dd>
                  <TaskStatusBadge status={t.status} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Ưu tiên</dt>
                <dd>
                  <PriorityBadge priority={t.priority} />
                </dd>
              </div>
              <div>
                <dt className="mb-1.5 text-slate-500">Người thực hiện</dt>
                <dd className="flex items-center gap-2">
                  <PersonAvatar name={t.assignee_name} url={t.assignee_avatar} size={30} />
                  {t.assignee_id ? (
                    <Link href={`/employees/${t.assignee_id}/tasks`} className="min-w-0 hover:text-brand-700">
                      <span className="block truncate font-medium text-slate-800">{t.assignee_name}</span>
                      <span className="block truncate text-xs text-slate-500">{t.department_name ?? t.assignee_code}</span>
                    </Link>
                  ) : (
                    <span className="text-slate-400">Chưa giao</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="mb-1.5 text-slate-500">Người giao / nghiệm thu</dt>
                <dd className="flex items-center gap-2">
                  <PersonAvatar name={t.reporter_name} size={30} />
                  <span className="font-medium text-slate-800">{t.reporter_name ?? '—'}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Bắt đầu</dt>
                <dd className="text-slate-800">{t.start_date ? formatDate(t.start_date) : '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Hạn hoàn thành</dt>
                <dd>{t.due_date ? <DueLabel due={t.due_date} status={t.status} /> : <span className="text-slate-400">—</span>}</dd>
              </div>
              {t.completed_at && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Hoàn thành lúc</dt>
                  <dd className="text-slate-800">{formatDateTime(t.completed_at)}</dd>
                </div>
              )}
              <div>
                <dt className="mb-1.5 flex justify-between text-slate-500">
                  Tiến độ <span className="font-medium text-slate-800 tabular-nums">{t.progress}%</span>
                </dt>
                <dd className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full" style={{ width: `${t.progress}%`, background: TASK_STATUS_COLORS[t.status] }} />
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="Lịch sử">
            {t.activities.length === 0 ? (
              <p className="text-sm text-slate-400">Chưa có hoạt động</p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {t.activities.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute top-0 -left-[29px] flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white text-[10px] text-slate-500 ring-1 ring-slate-200">
                      {ACTIVITY_ICON[a.action] ?? '•'}
                    </span>
                    <p className="text-sm text-slate-700">
                      <strong className="font-medium text-slate-900">{a.user_name ?? 'Hệ thống'}</strong> {a.detail}
                    </p>
                    <p className="text-xs text-slate-400">{formatDateTime(a.created_at)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
