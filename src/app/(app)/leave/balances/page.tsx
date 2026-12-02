import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { listLeaveBalances } from '@/services/leave-balance.service';
import { ANNUAL_LEAVE_CODE, listLeaveTypes, leaveTypeOptions } from '@/services/leave-type.service';
import Link from 'next/link';
import { departmentOptions, yearOptions } from '@/services/lookup.service';
import type { LeaveBalanceWithNames } from '@/types';

export const metadata = { title: 'Quỹ phép' };

export default async function LeaveBalancesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('leave');
  const sp = await searchParams;
  const year = spNumber(sp.year, new Date().getFullYear()) ?? new Date().getFullYear();
  const scope = await getAccessScope(user, 'leave');
  const canManage = can(user.role, 'leave', 'manage');
  const [result, leaveTypes, departments, activeTypes] = await Promise.all([
    listLeaveBalances(scope, {
      year,
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: parsePageSize(sp.per_page),
      search: sp.search,
      leave_type_id: sp.leave_type_id,
      department_id: sp.department_id,
    }),
    leaveTypeOptions(),
    scope.kind === 'self' ? Promise.resolve([]) : departmentOptions(),
    listLeaveTypes({ is_active: '1' }),
  ]);
  const annualTypeId = activeTypes.find((t) => t.code === ANNUAL_LEAVE_CODE)?.id;
  const ownAnnual = scope.kind === 'self' ? result.items.find((r) => r.leave_type_id === annualTypeId) : undefined;
  const explainHref = (r: LeaveBalanceWithNames): string =>
    `/leave/balances/explain?leave_type_id=${r.leave_type_id}&year=${r.year}${scope.kind === 'self' ? '' : `&employee_id=${r.employee_id}`}`;

  const columns: Column<LeaveBalanceWithNames>[] = [];
  if (scope.kind !== 'self') {
    columns.push({ key: 'employee_name', header: 'Nhân viên', render: (r) => <span>{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></span> });
  }
  columns.push(
    { key: 'leave_type_name', header: 'Loại phép' },
    { key: 'entitled_days', header: 'Được hưởng', align: 'right' },
    { key: 'carried_over_days', header: 'Năm trước chuyển sang', align: 'right' },
    { key: 'adjustment_days', header: 'Điều chỉnh', align: 'right' },
    { key: 'used_days', header: 'Đã dùng', align: 'right' },
    {
      key: 'remaining_days',
      header: 'Còn lại',
      align: 'right',
      render: (r) => {
        // Canh bao tu chinh sach phep nam (vd so du am sau khi tinh lai) - cot them boi migration 053
        const flag = (r as LeaveBalanceWithNames & { balance_flag?: string | null }).balance_flag;
        return (
          <span className="inline-flex items-center gap-1.5">
            {flag && (
              <span title={flag}>
                <Badge tone="yellow">Cần xem xét</Badge>
              </span>
            )}
            <strong className={r.remaining_days <= 0 ? 'text-red-600' : 'text-emerald-700'}>{r.remaining_days}</strong>
          </span>
        );
      },
    },
    {
      key: 'explain',
      header: '',
      align: 'right',
      render: (r) => (
        <Link href={explainHref(r)} className="text-xs font-medium text-brand-700 hover:underline">
          Diễn giải
        </Link>
      ),
    },
  );
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <LinkButton href={`/leave/balances/${r.id}/edit`} variant="secondary" size="sm">
          Điều chỉnh
        </LinkButton>
      ),
    });
  }

  const filters: FilterField[] = [
    { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
    { name: 'leave_type_id', label: 'Loại phép', type: 'select', options: leaveTypes },
  ];
  if (scope.kind !== 'self') {
    filters.unshift({ name: 'search', label: 'Nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' });
    filters.push({ name: 'department_id', label: 'Phòng ban', type: 'select', options: departments });
  }

  return (
    <>
      <PageHeader
        title={`Quỹ phép năm ${year}`}
        description="Phép năm được tính theo số tháng làm việc trong năm, cộng thêm 1 ngày cho mỗi 5 năm thâm niên"
        breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Quỹ phép' }]}
        actions={
          <>
            {ownAnnual && (
              <LinkButton href={explainHref(ownAnnual)} variant="secondary">
                Vì sao tôi có {ownAnnual.entitled_days} ngày phép?
              </LinkButton>
            )}
            <ExportButtons endpoint="/api/exports/leave_balances" params={sp} />
            {canManage && (
            <>
              <ActionButton
                endpoint="/api/leave-balances/initialize"
                size="md"
                promptMessage="Khởi tạo quỹ phép cho toàn bộ nhân viên đang làm việc. Nhập năm:"
                promptField="year"
                promptRequired
              >
                Khởi tạo quỹ phép năm
              </ActionButton>
              <LinkButton href="/leave/policy" variant="secondary">
                Chính sách phép năm
              </LinkButton>
              <LinkButton href="/leave/balances/new">+ Thêm quỹ phép</LinkButton>
            </>
            )}
          </>
        }
      />
      <Card flush>
        <FilterBar basePath="/leave/balances" values={{ ...sp, year: String(year) }} fields={filters} />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có quỹ phép cho năm này" />
        <Pagination basePath="/leave/balances" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
