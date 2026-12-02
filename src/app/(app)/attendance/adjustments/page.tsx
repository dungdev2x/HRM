import { ApprovalProgress } from '@/components/approval/ApprovalProgress';
import { ActionButton, ApprovalButtons } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { getAccessScope } from '@/lib/scope';
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { listAdjustments } from '@/services/attendance-adjustment.service';
import { APPROVAL_STATUS_LABELS, toOptions, type AttendanceAdjustmentWithNames } from '@/types';

export const metadata = { title: 'Giải trình chấm công' };

export default async function AdjustmentsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('attendance');
  const sp = await searchParams;
  const scope = await getAccessScope(user, 'attendance');
  const result = await listAdjustments(scope, {
    page: spNumber(sp.page, 1) ?? 1,
    pageSize: parsePageSize(sp.per_page),
    status: sp.status,
    search: sp.search,
    from: sp.from,
    to: sp.to,
  });
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([
    getDecidableRequestIds(user, 'attendance_adjustment', ids),
    getApprovalProgressMap('attendance_adjustment', ids),
  ]);

  const columns: Column<AttendanceAdjustmentWithNames>[] = [
    { key: 'employee_name', header: 'Nhân viên', render: (r) => <span>{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></span> },
    { key: 'work_date', header: 'Ngày công', render: (r) => formatDate(r.work_date) },
    { key: 'requested_check_in', header: 'Giờ vào đề nghị', render: (r) => formatDateTime(r.requested_check_in) },
    { key: 'requested_check_out', header: 'Giờ ra đề nghị', render: (r) => formatDateTime(r.requested_check_out) },
    { key: 'reason', header: 'Lý do', className: 'max-w-xs', render: (r) => <span className="line-clamp-2">{r.reason}</span> },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div>
          <StatusBadge value={r.status} labels={APPROVAL_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
          {r.approver_name && <div className="mt-0.5 text-[11px] text-slate-400">{r.approver_name}</div>}
          {r.reject_reason && <div className="mt-0.5 text-[11px] text-red-500">{r.reject_reason}</div>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        if (r.status !== 'pending') return null;
        if (decidable.has(r.id)) {
          return <ApprovalButtons endpoint={`/api/attendance-adjustments/${r.id}/approve`} />;
        }
        if (r.employee_id === user.employee_id) {
          return (
            <ActionButton endpoint={`/api/attendance-adjustments/${r.id}/cancel`} confirmTitle="Hủy đơn giải trình" confirmMessage="Đơn giải trình sẽ bị hủy và không được gửi đi duyệt nữa. Thao tác này không thể hoàn tác." confirmLabel="Hủy đơn" tone="danger">
              Hủy
            </ActionButton>
          );
        }
        return null;
      },
    },
  ];

  const filters: FilterField[] = [
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(APPROVAL_STATUS_LABELS) },
    { name: 'from', label: 'Từ ngày', type: 'date' },
    { name: 'to', label: 'Đến ngày', type: 'date' },
  ];
  if (scope.kind !== 'self') filters.unshift({ name: 'search', label: 'Nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' });

  return (
    <>
      <PageHeader
        title="Giải trình chấm công"
        description="Đề nghị sửa giờ vào, giờ ra khi quên chấm công hoặc chấm sai"
        breadcrumbs={[{ label: 'Chấm công', href: '/attendance' }, { label: 'Giải trình' }]}
        actions={<LinkButton href="/attendance/adjustments/new">+ Gửi giải trình</LinkButton>}
      />
      <Card flush>
        <FilterBar basePath="/attendance/adjustments" values={sp} fields={filters} />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination basePath="/attendance/adjustments" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
