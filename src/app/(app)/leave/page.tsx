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
import { formatDate, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { leaveTypeOptions } from '@/services/leave-type.service';
import { listLeaveRequests } from '@/services/leave-request.service';
import { departmentOptions } from '@/services/lookup.service';
import { APPROVAL_STATUS_LABELS, LEAVE_SESSION_LABELS, toOptions, type LeaveRequestWithNames } from '@/types';

export const metadata = { title: 'Đơn nghỉ phép' };

function sessionHint(r: LeaveRequestWithNames): string {
  const parts: string[] = [];
  if (r.start_session !== 'full') parts.push(`từ ${LEAVE_SESSION_LABELS[r.start_session].toLowerCase()}`);
  if (r.end_session !== 'full' && r.end_date !== r.start_date) parts.push(`đến ${LEAVE_SESSION_LABELS[r.end_session].toLowerCase()}`);
  return parts.join(', ');
}

export default async function LeaveRequestsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('leave');
  const sp = await searchParams;
  const scope = await getAccessScope(user, 'leave');
  const isManager = can(user.role, 'leave', 'manage');
  const today = todayString();
  const [result, leaveTypes, departments] = await Promise.all([
    listLeaveRequests(scope, {
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: 20,
      status: sp.status,
      leave_type_id: sp.leave_type_id,
      department_id: sp.department_id,
      search: sp.search,
      from: sp.from,
      to: sp.to,
    }),
    leaveTypeOptions(),
    scope.kind === 'self' ? Promise.resolve([]) : departmentOptions(),
  ]);
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([getDecidableRequestIds(user, 'leave', ids), getApprovalProgressMap('leave', ids)]);

  const columns: Column<LeaveRequestWithNames>[] = [];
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
    { key: 'leave_type_name', header: 'Loại phép' },
    {
      key: 'period',
      header: 'Thời gian',
      render: (r) => (
        <div>
          <Link href={`/leave/${r.id}`} className="text-brand-700 hover:underline">
            {formatDate(r.start_date)}
            {r.end_date !== r.start_date ? ` → ${formatDate(r.end_date)}` : ''}
          </Link>
          {sessionHint(r) && <div className="text-xs text-slate-400">{sessionHint(r)}</div>}
        </div>
      ),
    },
    { key: 'total_days', header: 'Số ngày', align: 'right' },
    { key: 'reason', header: 'Lý do', className: 'max-w-xs', render: (r) => <span className="line-clamp-2">{r.reason}</span> },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div>
          <StatusBadge value={r.status} labels={APPROVAL_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
          {r.approver_name && <div className="mt-0.5 text-[11px] text-slate-400">{r.approver_name}</div>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        if (r.status === 'pending' && decidable.has(r.id)) {
          return <ApprovalButtons endpoint={`/api/leave-requests/${r.id}/approve`} />;
        }
        const isOwner = r.employee_id === user.employee_id;
        const cancellable =
          r.status === 'pending' ? isOwner || isManager : r.status === 'approved' && (isManager || (isOwner && r.start_date > today));
        return cancellable ? (
          <ActionButton endpoint={`/api/leave-requests/${r.id}/cancel`} confirmMessage="Hủy đơn nghỉ phép này?">
            Hủy
          </ActionButton>
        ) : null;
      },
    },
  );

  const filters: FilterField[] = [
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(APPROVAL_STATUS_LABELS) },
    { name: 'leave_type_id', label: 'Loại phép', type: 'select', options: leaveTypes },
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
        title="Đơn nghỉ phép"
        description={scope.kind === 'self' ? 'Các đơn nghỉ phép của bạn' : 'Quản lý và phê duyệt đơn nghỉ phép'}
        actions={
          <>
            <ExportButtons endpoint="/api/exports/leave_requests" params={sp} />
            <LinkButton href="/leave/calendar" variant="secondary">
              Lịch nghỉ
            </LinkButton>
            <span data-tour="leave-create">
              <LinkButton href="/leave/new">+ Tạo đơn nghỉ</LinkButton>
            </span>
          </>
        }
      />
      <Card flush>
        <FilterBar basePath="/leave" values={sp} fields={filters} />
        <DataTable columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination basePath="/leave" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
