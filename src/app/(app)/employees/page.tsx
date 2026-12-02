import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getEmployeeScope, listEmployees } from '@/services/employee.service';
import { departmentOptions, positionOptions } from '@/services/lookup.service';
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  toOptions,
  type EmployeeStatus,
  type EmployeeWithRelations,
  type EmploymentType,
} from '@/types';

export const metadata = { title: 'Nhân viên' };

export default async function EmployeesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('employees');
  const sp = await searchParams;
  const scope = await getEmployeeScope(user);
  const [result, departments, positions] = await Promise.all([
    listEmployees(
      {
        search: sp.search,
        department_id: spNumber(sp.department_id),
        position_id: spNumber(sp.position_id),
        status: (sp.status || undefined) as EmployeeStatus | undefined,
        employment_type: (sp.employment_type || undefined) as EmploymentType | undefined,
      },
      spNumber(sp.page, 1),
      parsePageSize(sp.per_page),
      scope,
    ),
    departmentOptions(false),
    positionOptions(false),
  ]);
  const canManage = can(user.role, 'employees', 'manage');

  const columns: Column<EmployeeWithRelations>[] = [
    { key: 'employee_code', header: 'Mã NV', render: (r) => <span className="font-mono text-xs">{r.employee_code}</span> },
    {
      key: 'full_name',
      header: 'Họ tên',
      render: (r) => (
        <div>
          <Link href={`/employees/${r.id}`} className="font-medium text-brand-700 hover:underline">
            {r.full_name}
          </Link>
          <p className="text-xs text-slate-500">{r.email ?? r.phone ?? ''}</p>
        </div>
      ),
    },
    { key: 'department_name', header: 'Phòng ban' },
    { key: 'position_name', header: 'Chức vụ' },
    { key: 'employment_type', header: 'Loại hình', render: (r) => EMPLOYMENT_TYPE_LABELS[r.employment_type] },
    { key: 'hire_date', header: 'Ngày vào', render: (r) => formatDate(r.hire_date) },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={EMPLOYEE_STATUS_LABELS} /> },
  ];
  if (canManage) {
    columns.splice(6, 0, { key: 'base_salary', header: 'Lương CB', align: 'right', render: (r) => formatCurrency(r.base_salary) });
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Xem hồ sơ', icon: 'view', href: `/employees/${r.id}` },
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/employees/${r.id}/edit` },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Nhân viên"
        description="Hồ sơ nhân sự toàn công ty"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/employees" params={sp} />
            {canManage && <LinkButton href="/employees/new">+ Thêm nhân viên</LinkButton>}
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/employees"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã, tên, email, SĐT, CCCD' },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
            { name: 'position_id', label: 'Chức vụ', type: 'select', options: positions },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(EMPLOYEE_STATUS_LABELS) },
            { name: 'employment_type', label: 'Loại hình', type: 'select', options: toOptions(EMPLOYMENT_TYPE_LABELS) },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/employees" searchParams={sp} />
      </Card>
    </>
  );
}
