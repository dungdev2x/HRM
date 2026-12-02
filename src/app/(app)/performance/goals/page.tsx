import { ExportButtons } from '@/components/ui/ExportButtons';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatNumber } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { listGoals, reviewCycleOptions } from '@/services/performance.service';
import { GOAL_STATUS_LABELS, toOptions, type PerformanceGoalWithNames } from '@/types';
import { assignableEmployeeOptions } from './goal-options';

export const metadata = { title: 'Mục tiêu KPI' };

export default async function GoalsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('performance');
  const sp = await searchParams;
  const [goals, cycles, assignable] = await Promise.all([
    listGoals(user, { cycle_id: spNumber(sp.cycle_id), employee_id: spNumber(sp.employee_id), status: sp.status }),
    reviewCycleOptions(),
    assignableEmployeeOptions(user),
  ]);
  const canAssign = assignable.length > 0;
  const assignableIds = new Set(assignable.map((o) => Number(o.value)));

  const columns: Column<PerformanceGoalWithNames>[] = [
    {
      key: 'title',
      header: 'Mục tiêu',
      render: (g) => (
        <div>
          <p className="font-medium text-slate-800">{g.title}</p>
          {g.description && <p className="line-clamp-1 text-xs text-slate-500">{g.description}</p>}
        </div>
      ),
    },
    { key: 'employee_name', header: 'Nhân viên', render: (g) => `${g.employee_name} (${g.employee_code})` },
    { key: 'cycle_name', header: 'Kỳ' },
    { key: 'weight', header: 'Trọng số', align: 'right', render: (g) => `${formatNumber(g.weight)}%` },
    {
      key: 'target',
      header: 'Chỉ tiêu / Thực đạt',
      align: 'right',
      render: (g) => `${formatNumber(g.target_value)} / ${formatNumber(g.actual_value)}${g.unit ? ` ${g.unit}` : ''}`,
    },
    { key: 'progress', header: 'Tiến độ', className: 'min-w-36', render: (g) => <ProgressBar value={g.progress} tone={g.progress >= 100 ? 'green' : 'brand'} /> },
    { key: 'due_date', header: 'Hạn', render: (g) => formatDate(g.due_date) },
    { key: 'status', header: 'Trạng thái', render: (g) => <StatusBadge value={g.status} labels={GOAL_STATUS_LABELS} tones={{ not_started: 'gray' }} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (g) => {
        const manage = assignableIds.has(g.employee_id);
        const own = g.employee_id === user.employee_id;
        if (!manage && !own) return null;
        return (
          <ActionMenu
            items={[
              { kind: 'link', label: manage ? 'Chỉnh sửa' : 'Cập nhật tiến độ', icon: 'edit', href: `/performance/goals/${g.id}/edit` },
              manage && { kind: 'separator' },
              manage && {
                kind: 'delete',
                endpoint: `/api/performance-goals/${g.id}`,
                confirmTitle: 'Xóa mục tiêu',
                confirmMessage: `Mục tiêu “${g.title}” của ${g.employee_name} sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        );
      },
    },
  ];

  const filters: FilterField[] = [
    { name: 'cycle_id', label: 'Kỳ đánh giá', type: 'select', options: cycles },
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(GOAL_STATUS_LABELS) },
  ];
  if (canAssign) filters.unshift({ name: 'employee_id', label: 'Nhân viên', type: 'select', options: assignable });

  return (
    <>
      <PageHeader
        title="Mục tiêu KPI"
        description="Giao và theo dõi mục tiêu của nhân viên theo kỳ đánh giá"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/performance_goals" params={sp} />
            {canAssign && <LinkButton href="/performance/goals/new">+ Giao mục tiêu</LinkButton>}
          </>
        }
      />
      <Card flush>
        <FilterBar basePath="/performance/goals" values={sp} fields={filters} />
        <DataTable columns={columns} rows={goals} rowKey={(g) => g.id} emptyText="Chưa có mục tiêu" />
      </Card>
    </>
  );
}
