import Link from 'next/link';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, todayString } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { listChecklists, listChecklistTemplates, listMyTasks } from '@/services/onboarding.service';
import { toOptions } from '@/types';
import { CHECKLIST_ASSIGNEE_LABELS, CHECKLIST_STATUS_LABELS, CHECKLIST_TYPE_LABELS } from '@/types/onboarding';
import { ItemActions } from './ItemActions';

export const metadata = { title: 'Tiếp nhận & nghỉ việc' };

export default async function OnboardingPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('onboarding');
  const sp = await searchParams;
  const canManage = can(user.role, 'onboarding', 'manage');
  const today = todayString();
  const [tasks, checklists, employees, templates] = await Promise.all([
    listMyTasks(user),
    listChecklists({ search: sp.search, checklist_type: sp.checklist_type, status: sp.status ?? 'in_progress' }, user),
    canManage ? employeeOptions({ includeInactive: true }) : Promise.resolve([]),
    canManage ? listChecklistTemplates() : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title="Danh sách công việc tiếp nhận & nghỉ việc"
        description="Các việc cần làm khi nhân viên mới vào và khi nhân viên nghỉ việc"
        actions={
          canManage && (
            <span data-tour="onboarding-create">
              <ModalForm
                triggerLabel="+ Tạo danh sách công việc"
                title="Tạo danh sách công việc cho nhân viên"
                description="Công việc lấy từ mẫu, hạn từng việc tính theo ngày mốc."
                endpoint="/api/checklists"
                method="POST"
                redirectTo="/onboarding/:id"
                initialValues={{ checklist_type: 'onboarding', reference_date: today }}
                sections={[
                  {
                    fields: [
                      { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees, colSpan: 2 },
                      { name: 'checklist_type', label: 'Loại', type: 'select', required: true, options: toOptions(CHECKLIST_TYPE_LABELS) },
                      { name: 'reference_date', label: 'Ngày mốc (ngày vào làm hoặc ngày làm việc cuối)', type: 'date', required: true },
                      {
                        name: 'template_id',
                        label: 'Mẫu danh sách công việc',
                        type: 'select',
                        options: templates.filter((t) => t.is_active).map((t) => ({ value: t.id, label: `${t.name} (${CHECKLIST_TYPE_LABELS[t.checklist_type]})` })),
                        helpText: 'Để trống: dùng mẫu mặc định của loại đã chọn',
                        colSpan: 2,
                      },
                    ],
                  },
                ]}
              />
            </span>
          )
        }
      />

      <div className="space-y-6">
        <Card title={`Việc của tôi (${tasks.length})`} flush>
          <div data-tour="onboarding-my-tasks">
            <DataTable
              rows={tasks}
              rowKey={(t) => t.id}
              emptyText="Không có việc nào đang chờ bạn"
              columns={[
                { key: 'title', header: 'Công việc', render: (t) => <span className="font-medium text-slate-800">{t.title}</span> },
                {
                  key: 'employee_name',
                  header: 'Nhân viên',
                  render: (t) => (
                    <Link href={`/onboarding/${t.checklist_id}`} className="text-brand-700 hover:underline">
                      {t.employee_name} <span className="text-xs text-slate-400">({CHECKLIST_TYPE_LABELS[t.checklist_type]})</span>
                    </Link>
                  ),
                },
                { key: 'assignee_type', header: 'Phụ trách', render: (t) => CHECKLIST_ASSIGNEE_LABELS[t.assignee_type] },
                {
                  key: 'due_date',
                  header: 'Hạn',
                  render: (t) => (t.due_date && t.due_date < today ? <Badge tone="red">{formatDate(t.due_date)}</Badge> : formatDate(t.due_date)),
                },
                { key: 'actions', header: '', align: 'right', render: (t) => <ItemActions itemId={t.id} status={t.status} /> },
              ]}
            />
          </div>
        </Card>

        <Card title="Danh sách công việc của nhân viên" flush>
          <FilterBar
            basePath="/onboarding"
            values={{ ...sp, status: sp.status ?? 'in_progress' }}
            fields={[
              { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
              { name: 'checklist_type', label: 'Loại', type: 'select', options: toOptions(CHECKLIST_TYPE_LABELS) },
              { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(CHECKLIST_STATUS_LABELS) },
            ]}
          />
          <DataTable
            rows={checklists}
            rowKey={(c) => c.id}
            emptyText="Chưa có danh sách công việc"
            columns={[
              {
                key: 'employee_name',
                header: 'Nhân viên',
                render: (c) => (
                  <Link href={`/onboarding/${c.id}`} className="font-medium text-brand-700 hover:underline">
                    {c.employee_name} <span className="text-xs text-slate-400">({c.employee_code})</span>
                  </Link>
                ),
              },
              { key: 'department_name', header: 'Phòng ban' },
              {
                key: 'checklist_type',
                header: 'Loại',
                render: (c) => <Badge tone={c.checklist_type === 'onboarding' ? 'blue' : 'orange'}>{CHECKLIST_TYPE_LABELS[c.checklist_type]}</Badge>,
              },
              { key: 'reference_date', header: 'Ngày mốc', render: (c) => formatDate(c.reference_date) },
              {
                key: 'progress',
                header: 'Tiến độ',
                className: 'min-w-44',
                render: (c) => (
                  <div>
                    <ProgressBar value={c.total_items ? (Number(c.done_items) / Number(c.total_items)) * 100 : 0} tone={c.status === 'completed' ? 'green' : 'brand'} />
                    <p className="text-xs text-slate-500">
                      {c.done_items}/{c.total_items} việc{Number(c.overdue_items) > 0 && <span className="text-red-600"> · {c.overdue_items} quá hạn</span>}
                    </p>
                  </div>
                ),
              },
              { key: 'status', header: 'Trạng thái', render: (c) => <StatusBadge value={c.status} labels={CHECKLIST_STATUS_LABELS} tones={{ in_progress: 'blue' }} /> },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
