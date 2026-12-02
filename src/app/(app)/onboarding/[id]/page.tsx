import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { canUpdateItem, getChecklist } from '@/services/onboarding.service';
import { toOptions } from '@/types';
import { CHECKLIST_ASSIGNEE_LABELS, CHECKLIST_ITEM_STATUS_LABELS, CHECKLIST_STATUS_LABELS, CHECKLIST_TYPE_LABELS } from '@/types/onboarding';
import { ItemActions } from '../ItemActions';

export const metadata = { title: 'Checklist' };

export default async function ChecklistDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('onboarding');
  const { id } = await params;
  const { checklist: c, items } = await findOr404(getChecklist(Number(id), user));
  const canManage = can(user.role, 'onboarding', 'manage');
  const today = todayString();
  const pct = c.total_items ? (Number(c.done_items) / Number(c.total_items)) * 100 : 0;

  return (
    <>
      <PageHeader
        title={`${CHECKLIST_TYPE_LABELS[c.checklist_type]}: ${c.employee_name}`}
        description={`${c.employee_code}${c.department_name ? ` · ${c.department_name}` : ''} · Ngày mốc ${formatDate(c.reference_date)}${c.template_name ? ` · Mẫu: ${c.template_name}` : ''}`}
        breadcrumbs={[{ label: 'Checklist', href: '/onboarding' }, { label: c.employee_name }]}
        actions={
          <>
            <StatusBadge value={c.status} labels={CHECKLIST_STATUS_LABELS} tones={{ in_progress: 'blue' }} />
            {canManage && (
              <>
                <ModalForm
                  triggerLabel="+ Thêm việc"
                  triggerVariant="secondary"
                  title="Thêm công việc phát sinh"
                  size="md"
                  endpoint={`/api/checklists/${c.id}/items`}
                  method="POST"
                  initialValues={{ assignee_type: 'hr' }}
                  sections={[
                    {
                      fields: [
                        { name: 'title', label: 'Công việc', type: 'text', required: true, colSpan: 2 },
                        { name: 'assignee_type', label: 'Phụ trách', type: 'select', required: true, options: toOptions(CHECKLIST_ASSIGNEE_LABELS) },
                        { name: 'due_date', label: 'Hạn', type: 'date' },
                        { name: 'description', label: 'Mô tả', type: 'textarea', rows: 2 },
                      ],
                    },
                  ]}
                />
                <ActionMenu
                  variant="button"
                  label="Thao tác"
                  items={[
                    {
                      kind: 'delete',
                      label: 'Xóa danh sách công việc',
                      endpoint: `/api/checklists/${c.id}`,
                      redirectTo: '/onboarding',
                      confirmTitle: 'Xóa danh sách công việc',
                      confirmMessage: `Danh sách công việc ${CHECKLIST_TYPE_LABELS[c.checklist_type].toLowerCase()} của ${c.employee_name} cùng toàn bộ công việc và tiến độ sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                    },
                  ]}
                />
              </>
            )}
          </>
        }
      />
      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-6">
          <div className="min-w-64 flex-1">
            <ProgressBar value={pct} tone={c.status === 'completed' ? 'green' : 'brand'} />
          </div>
          <span className="text-sm text-slate-600">
            Đã xong <strong>{c.done_items}</strong>/{c.total_items} việc
            {Number(c.overdue_items) > 0 && <span className="ml-2 text-red-600">· {c.overdue_items} việc quá hạn</span>}
          </span>
          {c.checklist_type === 'onboarding' && (
            <Link href={`/employees/${c.employee_id}`} className="text-sm text-brand-700 hover:underline">
              Xem hồ sơ nhân viên →
            </Link>
          )}
        </div>
      </Card>
      <Card title="Danh sách công việc" flush>
        <div data-tour="checklist-items">
          <DataTable
            rows={items}
            rowKey={(i) => i.id}
            emptyText="Danh sách chưa có công việc nào"
            columns={[
              {
                key: 'title',
                header: 'Công việc',
                render: (i) => (
                  <div className={i.status !== 'pending' ? 'text-slate-400' : ''}>
                    <p className={`font-medium ${i.status === 'done' ? 'line-through' : ''}`}>{i.title}</p>
                    {i.description && <p className="text-xs text-slate-500">{i.description}</p>}
                    {i.note && <p className="mt-0.5 text-xs text-slate-600 italic">Ghi chú: {i.note}</p>}
                  </div>
                ),
              },
              {
                key: 'assignee',
                header: 'Phụ trách',
                render: (i) => (
                  <div>
                    <p>{CHECKLIST_ASSIGNEE_LABELS[i.assignee_type]}</p>
                    {i.assignee_name && <p className="text-xs text-slate-500">{i.assignee_name}</p>}
                  </div>
                ),
              },
              {
                key: 'due_date',
                header: 'Hạn',
                render: (i) => (i.status === 'pending' && i.due_date && i.due_date < today ? <Badge tone="red">{formatDate(i.due_date)}</Badge> : formatDate(i.due_date)),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (i) => (
                  <div>
                    <StatusBadge value={i.status} labels={CHECKLIST_ITEM_STATUS_LABELS} tones={{ pending: 'gray', done: 'green', skipped: 'yellow' }} />
                    {i.done_at && <p className="mt-0.5 text-xs text-slate-400">{i.done_by_name} · {formatDateTime(i.done_at)}</p>}
                  </div>
                ),
              },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (i) => (canUpdateItem(user, i) && c.status !== undefined ? <ItemActions itemId={i.id} status={i.status} /> : null),
              },
            ]}
          />
        </div>
      </Card>
    </>
  );
}
