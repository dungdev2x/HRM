import { ExportButtons } from '@/components/ui/ExportButtons';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, label } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { listRewards } from '@/services/reward.service';
import { toOptions } from '@/types';
import {
  DISCIPLINE_LEVEL_LABELS,
  REWARD_TYPE_LABELS,
  REWARD_TYPES,
  type RewardDisciplineWithEmployee,
  type RewardType,
} from '@/types/payroll';

export const metadata = { title: 'Khen thưởng - Kỷ luật' };

export default async function RewardsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('rewards');
  const sp = await searchParams;
  const canManage = can(user.role, 'rewards', 'manage');
  const scope = await getAccessScope(user, 'rewards');
  const recordType = (REWARD_TYPES as readonly string[]).includes(sp.record_type ?? '') ? (sp.record_type as RewardType) : undefined;
  const result = await listRewards(
    { search: sp.search, record_type: recordType, from: sp.from, to: sp.to, page: spNumber(sp.page, 1) ?? 1, pageSize: parsePageSize(sp.per_page) },
    scope,
  );

  const columns: Column<RewardDisciplineWithEmployee>[] = [
    { key: 'decision_date', header: 'Ngày QĐ', render: (r) => formatDate(r.decision_date) },
    { key: 'decision_no', header: 'Số QĐ' },
    {
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          <p className="font-medium">{r.employee_name}</p>
          <p className="text-xs text-slate-500">
            {r.employee_code}
            {r.department_name ? ` · ${r.department_name}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'record_type', header: 'Loại', render: (r) => <StatusBadge value={r.record_type} labels={REWARD_TYPE_LABELS} /> },
    {
      key: 'title',
      header: 'Nội dung',
      render: (r) => (
        <div>
          <p>{r.title}</p>
          {r.discipline_level && <p className="text-xs text-slate-500">{label(DISCIPLINE_LEVEL_LABELS, r.discipline_level)}</p>}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Số tiền',
      align: 'right',
      render: (r) =>
        r.amount > 0 ? (
          <span className={r.record_type === 'reward' ? 'text-emerald-700' : 'text-red-700'}>
            {r.record_type === 'reward' ? '+' : '−'}
            {formatCurrency(r.amount)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'payroll',
      header: 'Bảng lương',
      render: (r) =>
        r.period_code ? <Badge tone="blue">Đã tính kỳ {r.period_code}</Badge> : r.include_in_payroll ? <Badge tone="yellow">Chờ tính</Badge> : '—',
    },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        r.payroll_period_id ? null : (
          <ActionMenu
            items={[
              { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/rewards/${r.id}/edit` },
              { kind: 'separator' },
              {
                kind: 'delete',
                endpoint: `/api/rewards/${r.id}`,
                confirmTitle: r.record_type === 'reward' ? 'Xóa quyết định khen thưởng' : 'Xóa quyết định kỷ luật',
                confirmMessage: `Quyết định “${r.title}”${r.decision_no ? ` (số ${r.decision_no})` : ''} của ${r.employee_name} sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        ),
    });
  }

  return (
    <>
      <PageHeader
        title="Khen thưởng - Kỷ luật"
        description={canManage ? 'Quản lý quyết định khen thưởng, kỷ luật của nhân viên' : 'Các quyết định khen thưởng, kỷ luật của bạn'}
        actions={
          <>
            <ExportButtons endpoint="/api/exports/rewards" params={sp} />
            {canManage && <LinkButton href="/rewards/new">+ Thêm quyết định</LinkButton>}
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/rewards"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Nhân viên, tiêu đề, số QĐ' },
            { name: 'record_type', label: 'Loại', type: 'select', options: toOptions(REWARD_TYPE_LABELS) },
            { name: 'from', label: 'Từ ngày', type: 'date' },
            { name: 'to', label: 'Đến ngày', type: 'date' },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có quyết định nào" />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/rewards" searchParams={sp} />
      </Card>
    </>
  );
}
