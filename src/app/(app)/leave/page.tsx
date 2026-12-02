import Link from 'next/link';
import { PersonAvatar } from '@/components/tasks/TaskBits';
import { ApprovalButtons } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatNumber, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { leaveTypeOptions } from '@/services/leave-type.service';
import { listLeaveRequests } from '@/services/leave-request.service';
import { departmentOptions } from '@/services/lookup.service';
import { APPROVAL_STATUS_LABELS, LEAVE_SESSION_LABELS, toOptions, type LeaveRequestWithNames } from '@/types';

export const metadata = { title: 'Đơn nghỉ phép' };

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** "T7, 06/12/2026" */
function dayLabel(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return `${WEEKDAY[d.getUTCDay()]}, ${formatDate(date)}`;
}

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
      pageSize: parsePageSize(sp.per_page),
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
        <div className="flex items-center gap-3">
          <PersonAvatar name={r.employee_name} size={34} />
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-800">{r.employee_name}</div>
            <div className="truncate text-xs text-slate-400">
              {r.employee_code}
              {r.department_name ? ` · ${r.department_name}` : ''}
            </div>
          </div>
        </div>
      ),
    });
  }
  columns.push(
    {
      key: 'leave_type_name',
      header: 'Loại phép',
      render: (r) => <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-700">{r.leave_type_name}</span>,
    },
    {
      key: 'period',
      header: 'Thời gian nghỉ',
      render: (r) => (
        <Link href={`/leave/${r.id}`} className="group block">
          <span className="font-medium whitespace-nowrap text-slate-800 group-hover:text-brand-700">
            {dayLabel(r.start_date)}
            {r.end_date !== r.start_date ? ` → ${dayLabel(r.end_date)}` : ''}
          </span>
          {sessionHint(r) && <span className="block text-xs text-slate-400">{sessionHint(r)}</span>}
        </Link>
      ),
    },
    {
      key: 'total_days',
      header: 'Số ngày',
      align: 'center',
      render: (r) => (
        <span className="inline-flex min-w-14 justify-center rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-brand-700 tabular-nums">
          {formatNumber(r.total_days)} ngày
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Lý do',
      className: 'max-w-xs',
      render: (r) => <span className="line-clamp-2 text-slate-600" title={r.reason ?? undefined}>{r.reason || <span className="text-slate-300">—</span>}</span>,
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => {
        const p = progress.get(r.id);
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge value={r.status} labels={APPROVAL_STATUS_LABELS} />
            {r.status === 'pending' && p && p.status === 'pending' && (
              <span className="text-[11px] leading-tight whitespace-nowrap text-slate-500">
                Bước {p.current_step}/{p.total_steps}
                {p.step_name ? ` · chờ ${p.step_name}` : ''}
              </span>
            )}
            {r.status !== 'pending' && r.approver_name && <span className="text-[11px] whitespace-nowrap text-slate-400">bởi {r.approver_name}</span>}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const isOwner = r.employee_id === user.employee_id;
        const cancellable =
          r.status === 'pending' ? isOwner || isManager : r.status === 'approved' && (isManager || (isOwner && r.start_date > today));
        const canDecide = r.status === 'pending' && decidable.has(r.id);
        return (
          <div className="flex items-center justify-end gap-1 whitespace-nowrap">
            {canDecide && <ApprovalButtons endpoint={`/api/leave-requests/${r.id}/approve`} />}
            <ActionMenu
              items={[
                { kind: 'link', label: 'Xem chi tiết', icon: 'view', href: `/leave/${r.id}` },
                cancellable && { kind: 'separator' },
                cancellable && {
                  kind: 'action',
                  label: 'Hủy đơn',
                  icon: 'close',
                  danger: true,
                  endpoint: `/api/leave-requests/${r.id}/cancel`,
                  confirmTitle: 'Hủy đơn nghỉ phép',
                  confirmMessage:
                    r.status === 'approved'
                      ? `Đơn nghỉ ${dayLabel(r.start_date)} đã được duyệt. Sau khi hủy, số ngày phép sẽ được hoàn lại vào quỹ phép của nhân viên.`
                      : `Đơn nghỉ ${dayLabel(r.start_date)} sẽ bị hủy và không tiếp tục quy trình phê duyệt.`,
                  confirmLabel: 'Hủy đơn',
                },
              ]}
            />
          </div>
        );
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
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination basePath="/leave" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
