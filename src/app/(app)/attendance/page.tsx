import { ExportButtons } from '@/components/ui/ExportButtons';
import { CheckInWidget } from '@/components/attendance/CheckInWidget';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatMinutes, formatTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { getTodayAttendance, listAttendance } from '@/services/attendance.service';
import { departmentOptions } from '@/services/lookup.service';
import { ATTENDANCE_STATUS_LABELS, CHECK_METHOD_LABELS, toOptions, type AttendanceRecordWithEmployee } from '@/types';

export const metadata = { title: 'Chấm công' };

export default async function AttendancePage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('attendance');
  const sp = await searchParams;
  const scope = await getAccessScope(user, 'attendance');
  const canManage = can(user.role, 'attendance', 'manage');
  const showEmployee = scope.kind !== 'self';

  const [result, today, departments] = await Promise.all([
    listAttendance(scope, {
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: parsePageSize(sp.per_page),
      from: sp.from,
      to: sp.to,
      department_id: sp.department_id,
      status: sp.status,
      search: sp.search,
    }),
    user.employee_id ? getTodayAttendance(user.employee_id) : Promise.resolve(null),
    showEmployee ? departmentOptions() : Promise.resolve([]),
  ]);

  const columns: Column<AttendanceRecordWithEmployee>[] = [
    { key: 'work_date', header: 'Ngày', render: (r) => formatDate(r.work_date) },
  ];
  if (showEmployee) {
    columns.push(
      { key: 'employee_name', header: 'Nhân viên', render: (r) => <span>{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></span> },
      { key: 'department_name', header: 'Phòng ban' },
    );
  }
  columns.push(
    { key: 'shift_name', header: 'Ca' },
    { key: 'check_in_at', header: 'Vào', render: (r) => formatTime(r.check_in_at) },
    { key: 'check_out_at', header: 'Ra', render: (r) => formatTime(r.check_out_at) },
    { key: 'late_minutes', header: 'Muộn', align: 'right', render: (r) => (r.late_minutes ? <span className="text-amber-600">{formatMinutes(r.late_minutes)}</span> : '—') },
    { key: 'early_leave_minutes', header: 'Sớm', align: 'right', render: (r) => (r.early_leave_minutes ? <span className="text-orange-600">{formatMinutes(r.early_leave_minutes)}</span> : '—') },
    { key: 'worked_minutes', header: 'Giờ làm', align: 'right', render: (r) => formatMinutes(r.worked_minutes) },
    { key: 'work_day_value', header: 'Công', align: 'right' },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={ATTENDANCE_STATUS_LABELS} /> },
    { key: 'check_in_method', header: 'Hình thức', render: (r) => CHECK_METHOD_LABELS[r.check_in_method] },
  );
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/attendance/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/attendance/${r.id}`,
              confirmTitle: 'Xóa bản ghi chấm công',
              confirmMessage: `Bản ghi chấm công ngày ${formatDate(r.work_date)}${r.employee_name ? ` của ${r.employee_name}` : ''} sẽ bị xóa và không còn được tính vào bảng công. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  const filters: FilterField[] = [
    { name: 'from', label: 'Từ ngày', type: 'date' },
    { name: 'to', label: 'Đến ngày', type: 'date' },
    { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(ATTENDANCE_STATUS_LABELS) },
  ];
  if (showEmployee) {
    filters.unshift({ name: 'search', label: 'Nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' });
    filters.push({ name: 'department_id', label: 'Phòng ban', type: 'select', options: departments });
  }

  return (
    <>
      <PageHeader
        title="Chấm công"
        description={scope.kind === 'self' ? 'Lịch sử chấm công của bạn' : 'Dữ liệu chấm công của nhân viên'}
        actions={
          <>
            <ExportButtons endpoint="/api/exports/attendance_records" params={sp} />
            <LinkButton href="/attendance/adjustments/new" variant="secondary">
              Gửi giải trình
            </LinkButton>
            {canManage && <LinkButton href="/attendance/new">+ Nhập chấm công</LinkButton>}
          </>
        }
      />
      {today && (
        <div className="mb-6">
          <CheckInWidget today={today} />
        </div>
      )}
      <Card flush>
        <FilterBar basePath="/attendance" values={sp} fields={filters} />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination basePath="/attendance" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
