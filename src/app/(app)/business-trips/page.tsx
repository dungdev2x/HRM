import Link from 'next/link';
import { ApprovalProgress } from '@/components/approval/ApprovalProgress';
import { ActionButton, ApprovalButtons } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatNumber, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { listBusinessTrips } from '@/services/business-trip.service';
import { departmentOptions } from '@/services/lookup.service';
import { toOptions } from '@/types';
import { BUSINESS_TRIP_STATUS_LABELS, TRANSPORT_LABELS, type BusinessTripWithNames } from '@/types/business-trip';

export const metadata = { title: 'Đơn công tác' };

export default async function BusinessTripsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('business_trips');
  const sp = await searchParams;
  const scope = await getAccessScope(user, 'business_trips');
  const isManager = can(user.role, 'business_trips', 'manage');
  const today = todayString();
  const [result, departments] = await Promise.all([
    listBusinessTrips(scope, {
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: parsePageSize(sp.per_page),
      status: sp.status,
      department_id: sp.department_id,
      search: sp.search,
      from: sp.from,
      to: sp.to,
    }),
    scope.kind === 'self' ? Promise.resolve([]) : departmentOptions(),
  ]);
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([getDecidableRequestIds(user, 'business_trip', ids), getApprovalProgressMap('business_trip', ids)]);

  const columns: Column<BusinessTripWithNames>[] = [];
  if (scope.kind !== 'self') {
    columns.push({
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          <div className="font-medium">{r.employee_name}</div>
          <div className="text-xs text-slate-400">
            {r.employee_code}
            {r.department_name ? ` · ${r.department_name}` : ''}
          </div>
        </div>
      ),
    });
  }
  columns.push(
    {
      key: 'destination',
      header: 'Nơi công tác',
      render: (r) => (
        <div>
          <Link href={`/business-trips/${r.id}`} className="font-medium text-brand-700 hover:underline">
            {r.destination}
          </Link>
          <div className="line-clamp-1 text-xs text-slate-500">{r.purpose}</div>
        </div>
      ),
    },
    {
      key: 'period',
      header: 'Thời gian',
      render: (r) => `${formatDate(r.start_date)}${r.end_date !== r.start_date ? ` → ${formatDate(r.end_date)}` : ''}`,
    },
    { key: 'total_days', header: 'Số ngày', align: 'right', render: (r) => formatNumber(r.total_days) },
    { key: 'transport', header: 'Phương tiện', render: (r) => TRANSPORT_LABELS[r.transport] },
    { key: 'estimated_cost', header: 'Chi phí dự kiến', align: 'right', render: (r) => formatCurrency(r.estimated_cost) },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div className="space-y-0.5">
          <StatusBadge value={r.status} labels={BUSINESS_TRIP_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        if (r.status === 'pending' && decidable.has(r.id)) return <ApprovalButtons endpoint={`/api/business-trips/${r.id}/approve`} />;
        const isOwner = r.employee_id === user.employee_id;
        const cancellable = r.status === 'pending' ? isOwner || isManager : r.status === 'approved' && (isManager || (isOwner && r.start_date > today));
        return cancellable ? (
          <ActionButton endpoint={`/api/business-trips/${r.id}/cancel`} confirmTitle="Hủy đơn công tác" confirmMessage="Đơn công tác sẽ bị hủy và không được xử lý tiếp.">
            Hủy
          </ActionButton>
        ) : null;
      },
    },
  );

  const filters: FilterField[] = [
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(BUSINESS_TRIP_STATUS_LABELS) },
    { name: 'from', label: 'Từ ngày', type: 'date' },
    { name: 'to', label: 'Đến ngày', type: 'date' },
  ];
  if (scope.kind !== 'self') {
    filters.unshift({ name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Nhân viên, nơi công tác' });
    filters.push({ name: 'department_id', label: 'Phòng ban', type: 'select', options: departments });
  }

  return (
    <>
      <PageHeader
        title="Đơn công tác"
        description={scope.kind === 'self' ? 'Các chuyến công tác của bạn' : 'Quản lý và phê duyệt đơn công tác'}
        actions={
          <>
            <ExportButtons endpoint="/api/business-trips/export" params={sp} />
            <span data-tour="business-trips-create">
              <LinkButton href="/business-trips/new">+ Đăng ký công tác</LinkButton>
            </span>
          </>
        }
      />
      <Card flush>
        <FilterBar basePath="/business-trips" values={sp} fields={filters} />
        <div data-tour="business-trips-table">
          <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có đơn công tác" />
        </div>
        <Pagination basePath="/business-trips" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
