import Link from 'next/link';
import { CategoryBadge, DueText, ProcessStatusBadge, processColor, startFormSections } from '@/components/processes/ProcessBits';
import { PersonAvatar } from '@/components/tasks/TaskBits';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { ProgressBar } from '@/components/ui/misc';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import {
  listProcessInstances,
  listProcessTemplates,
  processInstanceStats,
  processTemplateFilterOptions,
  processTemplateOptions,
  type ProcessInstanceFilter,
} from '@/services/process.service';
import { toOptions } from '@/types';
import { PROCESS_INSTANCE_STATUS_LABELS, processProgress } from '@/types/process';

export const metadata = { title: 'Quy trình' };

const MINE_OPTIONS = [
  { value: 'assigned', label: 'Việc của tôi' },
  { value: 'requested', label: 'Tôi khởi tạo' },
  { value: 'overdue', label: 'Bước đang quá hạn' },
];

export default async function ProcessesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('processes');
  const sp = await searchParams;
  const canManage = can(user.role, 'processes', 'manage');
  const filter: ProcessInstanceFilter = {
    search: sp.search,
    status: sp.status,
    template_id: spNumber(sp.template_id),
    mine: sp.mine,
  };
  const [list, stats, templates, templateOptions, filterTemplates, employees] = await Promise.all([
    listProcessInstances(user, filter, spNumber(sp.page, 1)!, parsePageSize(sp.per_page)),
    processInstanceStats(user),
    listProcessTemplates({ activeOnly: true }),
    processTemplateOptions(),
    processTemplateFilterOptions(),
    employeeOptions({ includeInactive: true }),
  ]);
  const gallery = templates.filter((t) => t.steps.length > 0);

  const fields: FilterField[] = [
    { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tiêu đề, quy trình, nhân viên liên quan' },
    { name: 'mine', label: 'Phạm vi', type: 'select', options: MINE_OPTIONS },
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(PROCESS_INSTANCE_STATUS_LABELS) },
    { name: 'template_id', label: 'Quy trình', type: 'select', options: filterTemplates },
  ];

  const statCards: { label: string; value: number; href: string; tone: string; accent?: boolean }[] = [
    { label: 'Chờ tôi xử lý', value: stats.my_turn, href: '/processes?mine=assigned&status=in_progress', tone: 'bg-brand-500', accent: stats.my_turn > 0 },
    { label: 'Đang thực hiện', value: stats.in_progress, href: '/processes?status=in_progress', tone: 'bg-blue-500' },
    { label: 'Bước quá hạn', value: stats.overdue, href: '/processes?mine=overdue', tone: 'bg-red-500', accent: stats.overdue > 0 },
    { label: 'Đã hoàn thành', value: stats.completed, href: '/processes?status=completed', tone: 'bg-emerald-500' },
  ];

  return (
    <>
      <PageHeader
        title="Quy trình"
        description={
          canManage
            ? 'Theo dõi các phiếu quy trình nghiệp vụ trong công ty và tiến độ từng bước'
            : 'Phiếu quy trình bạn khởi tạo, có liên quan hoặc đang chờ bạn xử lý'
        }
        actions={
          <>
            {canManage && (
              <LinkButton href="/processes/templates" variant="secondary">
                Mẫu quy trình
              </LinkButton>
            )}
            <ModalForm
              triggerLabel="+ Khởi tạo quy trình"
              title="Khởi tạo quy trình"
              description="Các bước, người phụ trách và hạn xử lý được lấy từ mẫu tại thời điểm khởi tạo."
              sections={startFormSections(templateOptions, employees)}
              endpoint="/api/processes"
              method="POST"
              redirectTo="/processes/:id"
              submitLabel="Khởi tạo"
            />
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((c) => (
          <Link key={c.label} href={c.href} className="card flex items-center gap-3 px-4 py-3 hover:border-brand-300">
            <span className={`h-8 w-1 rounded-full ${c.tone}`} />
            <div>
              <p className="text-xs text-slate-500">{c.label}</p>
              <p className={`text-xl font-semibold tabular-nums ${c.accent ? (c.tone === 'bg-red-500' ? 'text-red-600' : 'text-brand-700') : 'text-slate-900'}`}>{c.value}</p>
            </div>
          </Link>
        ))}
      </div>

      {gallery.length > 0 && (
        <section className="mb-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-800">Quy trình có sẵn</h2>
            <Link href="/processes/templates" className="text-sm text-brand-700 hover:underline">
              Xem tất cả mẫu →
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {gallery.map((t) => {
              const color = processColor(t.category, t.color);
              const days = t.steps.reduce((s, x) => s + Number(x.duration_days), 0);
              return (
                <div key={t.id} className="card flex flex-col overflow-hidden">
                  <div className="h-1" style={{ background: color }} />
                  <div className="flex flex-1 flex-col p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <CategoryBadge category={t.category} color={t.color} />
                      <span className="text-xs text-slate-400">{t.code}</span>
                    </div>
                    <h3 className="font-semibold text-slate-800">{t.name}</h3>
                    {t.description && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{t.description}</p>}
                    <p className="mt-3 text-xs text-slate-500">
                      {t.steps.length} bước · khoảng {days} ngày
                      {t.running_count > 0 && <span className="text-blue-600"> · {t.running_count} phiếu đang chạy</span>}
                    </p>
                    <div className="mt-auto pt-3">
                      <ModalForm
                        triggerLabel="Khởi tạo"
                        triggerVariant="secondary"
                        triggerSize="sm"
                        title={`Khởi tạo: ${t.name}`}
                        description={`${t.steps.length} bước: ${t.steps.map((s) => s.name).join(' → ')}`}
                        sections={startFormSections([], employees, false)}
                        extraValues={{ template_id: t.id }}
                        endpoint="/api/processes"
                        method="POST"
                        redirectTo="/processes/:id"
                        submitLabel="Khởi tạo"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <Card title="Phiếu quy trình" flush>
        <FilterBar fields={fields} values={sp} basePath="/processes" />
        <DataTable
          rows={list.items}
          rowKey={(i) => i.id}
          paginate={false}
          emptyText="Chưa có phiếu quy trình phù hợp"
          columns={[
            {
              key: 'title',
              header: 'Phiếu',
              className: 'max-w-sm',
              render: (i) => (
                <div className="min-w-0">
                  <Link href={`/processes/${i.id}`} className="font-medium text-slate-800 hover:text-brand-700">
                    {i.title}
                  </Link>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span>#{i.id}</span>
                    <span style={{ color: processColor(i.category, i.color) }}>{i.template_name}</span>
                    {i.subject_name && <span>· {i.subject_name}</span>}
                  </p>
                </div>
              ),
            },
            {
              key: 'current',
              header: 'Bước hiện tại',
              render: (i) =>
                i.status === 'in_progress' && i.current_step_name ? (
                  <div className="flex items-center gap-2">
                    <PersonAvatar name={i.current_assignee_name} url={i.current_assignee_avatar} size={26} />
                    <div className="min-w-0">
                      <p className="truncate text-sm text-slate-700">{i.current_step_name}</p>
                      <p className="truncate text-xs text-slate-400">
                        {i.current_assignee_role ? `${i.current_role_name ?? i.current_assignee_role}${i.current_assignee_name ? ` · ${i.current_assignee_name}` : ''}` : (i.current_assignee_name ?? 'Chưa xác định')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <span className="text-slate-400">—</span>
                ),
            },
            {
              key: 'due',
              header: 'Hạn bước',
              render: (i) => (i.status === 'in_progress' ? <DueText due={i.current_step_due} active /> : <span className="text-slate-400">—</span>),
            },
            {
              key: 'progress',
              header: 'Tiến độ',
              className: 'min-w-40',
              render: (i) => (
                <div>
                  <ProgressBar
                    value={processProgress(i.finished_steps, i.total_steps)}
                    tone={i.status === 'completed' ? 'green' : i.status === 'rejected' ? 'red' : i.status === 'cancelled' ? 'yellow' : 'brand'}
                  />
                  <p className="text-xs text-slate-400">
                    {i.finished_steps}/{i.total_steps} bước
                  </p>
                </div>
              ),
            },
            {
              key: 'requester',
              header: 'Khởi tạo',
              render: (i) => (
                <div>
                  <p className="text-sm text-slate-700">{i.requester_name ?? '—'}</p>
                  <p className="text-xs text-slate-400">{formatDate(i.started_at)}</p>
                </div>
              ),
            },
            { key: 'status', header: 'Trạng thái', render: (i) => <ProcessStatusBadge status={i.status} /> },
          ]}
        />
        <div className="border-t border-slate-100 px-4 py-3">
          <Pagination page={list.page} totalPages={list.totalPages} total={list.total} basePath="/processes" searchParams={sp} />
        </div>
      </Card>
    </>
  );
}
