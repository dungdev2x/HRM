import { ActionMenu } from '@/components/ui/ActionMenu';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { departmentOptions } from '@/services/lookup.service';
import { listShiftAssignments, shiftOptions } from '@/services/shift.service';
import type { ShiftAssignmentWithNames } from '@/types';

export const metadata = { title: 'Phân ca' };

const WEEKDAY_NAMES: Record<string, string> = { '1': 'T2', '2': 'T3', '3': 'T4', '4': 'T5', '5': 'T6', '6': 'T7', '7': 'CN' };

export default async function ShiftAssignmentsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('shifts');
  const sp = await searchParams;
  const canManage = can(user.role, 'shifts', 'manage');
  const [result, shifts, departments] = await Promise.all([
    listShiftAssignments({
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: parsePageSize(sp.per_page),
      search: sp.search,
      shift_id: sp.shift_id,
      department_id: sp.department_id,
    }),
    shiftOptions(),
    departmentOptions(),
  ]);

  const columns: Column<ShiftAssignmentWithNames>[] = [
    { key: 'employee_name', header: 'Nhân viên', render: (r) => <span>{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></span> },
    { key: 'shift_name', header: 'Ca', render: (r) => `${r.shift_name} (${r.shift_code})` },
    { key: 'weekdays', header: 'Các thứ', render: (r) => r.weekdays.split(',').map((d) => WEEKDAY_NAMES[d] ?? d).join(', ') },
    { key: 'effective_from', header: 'Từ ngày', render: (r) => formatDate(r.effective_from) },
    { key: 'effective_to', header: 'Đến ngày', render: (r) => (r.effective_to ? formatDate(r.effective_to) : 'Không giới hạn') },
    { key: 'note', header: 'Ghi chú' },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/attendance/shift-assignments/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/shift-assignments/${r.id}`,
              confirmTitle: 'Xóa phân ca',
              confirmMessage: `Phân ca “${r.shift_name}” của ${r.employee_name} sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Phân ca làm việc"
        description="Nhân viên chưa được phân ca sẽ áp dụng ca mặc định"
        actions={canManage && <LinkButton href="/attendance/shift-assignments/new">+ Phân ca</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/attendance/shift-assignments"
          values={sp}
          fields={[
            { name: 'search', label: 'Nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
            { name: 'shift_id', label: 'Ca', type: 'select', options: shifts },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination basePath="/attendance/shift-assignments" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
