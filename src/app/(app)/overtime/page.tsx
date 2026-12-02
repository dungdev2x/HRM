import { ApprovalProgress } from '@/components/approval/ApprovalProgress';
import { ActionButton, ApprovalButtons } from '@/components/ui/ActionButton';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatNumber, formatTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { departmentOptions } from '@/services/lookup.service';
import { listOvertimeRequests } from '@/services/overtime.service';
import { APPROVAL_STATUS_LABELS, OVERTIME_TYPE_LABELS, toOptions, type OvertimeRequestWithNames } from '@/types';

export const metadata = { title: 'Làm thêm giờ' };

export default async function OvertimePage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('overtime');
  const sp = await searchParams;
  const scope = await getAccessScope(user, 'overtime');
  const isManager = can(user.role, 'overtime', 'manage');
  const [result, departments] = await Promise.all([
    listOvertimeRequests(scope, {
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: parsePageSize(sp.per_page),
      status: sp.status,
      overtime_type: sp.overtime_type,
      department_id: sp.department_id,
      search: sp.search,
      from: sp.from,
      to: sp.to,
    }),
    scope.kind === 'self' ? Promise.resolve([]) : departmentOptions(),
  ]);
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([getDecidableRequestIds(user, 'overtime', ids), getApprovalProgressMap('overtime', ids)]);
  const approvedHours = result.items.filter((r) => r.status === 'approved').reduce((s, r) => s + Number(r.hours), 0);

  const columns: Column<OvertimeRequestWithNames>[] = [];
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
    { key: 'work_date', header: 'Ngày', render: (r) => formatDate(r.work_date) },
    { key: 'time', header: 'Thời gian', render: (r) => `${formatTime(r.start_time)} – ${formatTime(r.end_time)}` },
    { key: 'hours', header: 'Số giờ', align: 'right', render: (r) => formatNumber(r.hours) },
    { key: 'overtime_type', header: 'Loại', render: (r) => OVERTIME_TYPE_LABELS[r.overtime_type] },
    { key: 'rate_multiplier', header: 'Hệ số', align: 'right', render: (r) => `×${formatNumber(r.rate_multiplier)}` },
    { key: 'reason', header: 'Nội dung', className: 'max-w-xs', render: (r) => <span className="line-clamp-2">{r.reason}</span> },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div>
          <StatusBadge value={r.status} labels={APPROVAL_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
          {r.compensate_with_leave && (
            <div className="text-[11px] text-emerald-700">
              Nghỉ bù{r.comp_leave_days ? `: +${r.comp_leave_days} ngày` : ''}
            </div>
          )}
          {r.reject_reason && <div className="mt-0.5 text-[11px] text-red-500">{r.reject_reason}</div>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        if (r.status === 'pending' && decidable.has(r.id)) {
          return <ApprovalButtons endpoint={`/api/overtime-requests/${r.id}/approve`} />;
        }
        const cancellable = (r.status === 'pending' && (r.employee_id === user.employee_id || isManager)) || (r.status === 'approved' && isManager);
        return cancellable ? (
          <ActionButton endpoint={`/api/overtime-requests/${r.id}/cancel`} confirmMessage="Hủy đơn làm thêm giờ này?">
            Hủy
          </ActionButton>
        ) : null;
      },
    },
  );

  const filters: FilterField[] = [
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(APPROVAL_STATUS_LABELS) },
    { name: 'overtime_type', label: 'Loại', type: 'select', options: toOptions(OVERTIME_TYPE_LABELS) },
    { name: 'from', label: 'Từ ngày', type: 'date' },
    { name: 'to', label: 'Đến ngày', type: 'date' },
  ];
  if (scope.kind !== 'self') {
    filters.unshift({ name: 'search', label: 'Nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' });
    filters.push({ name: 'department_id', label: 'Phòng ban', type: 'select', options: departments });
  }

  return (
    <>
      <PageHeader
        title="Làm thêm giờ"
        description="Đăng ký và phê duyệt giờ làm thêm (OT) — giờ đã duyệt được tính vào lương"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/overtime_requests" params={sp} />
            <span data-tour="overtime-create">
              <LinkButton href="/overtime/new">+ Đăng ký làm thêm</LinkButton>
            </span>
          </>
        }
      />
      <Card flush>
        <FilterBar basePath="/overtime" values={sp} fields={filters} />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <div className="border-t border-slate-200 px-5 py-2 text-right text-sm text-slate-500">
          Tổng giờ đã duyệt (trang này): <strong className="text-slate-700">{formatNumber(approvedHours)}</strong>
        </div>
        <Pagination basePath="/overtime" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
