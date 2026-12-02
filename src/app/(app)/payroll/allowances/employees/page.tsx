import { ActionMenu } from '@/components/ui/ActionMenu';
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
import { allowanceTypeOptions, listEmployeeAllowances } from '@/services/allowance.service';
import type { EmployeeAllowanceWithNames } from '@/types/payroll';

export const metadata = { title: 'Phụ cấp nhân viên' };

export default async function EmployeeAllowancesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('allowances');
  const sp = await searchParams;
  const canManage = can(user.role, 'allowances', 'manage');
  const [result, types] = await Promise.all([
    listEmployeeAllowances({
      search: sp.search,
      allowance_type_id: spNumber(sp.allowance_type_id),
      active: sp.active,
      page: spNumber(sp.page, 1) ?? 1,
      pageSize: parsePageSize(sp.per_page),
    }),
    allowanceTypeOptions(),
  ]);
  const columns: Column<EmployeeAllowanceWithNames>[] = [
    { key: 'employee_code', header: 'Mã NV', render: (r) => <span className="font-mono text-xs">{r.employee_code}</span> },
    { key: 'employee_name', header: 'Nhân viên', render: (r) => <span className="font-medium">{r.employee_name}</span> },
    { key: 'allowance_name', header: 'Phụ cấp' },
    { key: 'amount', header: 'Số tiền / tháng', align: 'right', render: (r) => formatCurrency(r.amount) },
    { key: 'effective_from', header: 'Từ ngày', render: (r) => formatDate(r.effective_from) },
    { key: 'effective_to', header: 'Đến ngày', render: (r) => (r.effective_to ? formatDate(r.effective_to) : 'Không thời hạn') },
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
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/payroll/allowances/employees/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/employee-allowances/${r.id}`,
              confirmTitle: 'Xóa phụ cấp nhân viên',
              confirmMessage: `Phụ cấp “${r.allowance_name}” của ${r.employee_name} sẽ bị xóa và không còn được tính vào các kỳ lương sau. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }
  return (
    <>
      <PageHeader
        title="Phụ cấp"
        description="Danh mục phụ cấp và phụ cấp áp dụng cho từng nhân viên"
        actions={canManage && <LinkButton href="/payroll/allowances/employees/new">+ Gán phụ cấp cho nhân viên</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/payroll/allowances/employees"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
            { name: 'allowance_type_id', label: 'Loại phụ cấp', type: 'select', options: types },
            { name: 'active', label: 'Hiệu lực', type: 'select', options: [{ value: '1', label: 'Đang hiệu lực' }] },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có phụ cấp nào được gán" />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/payroll/allowances/employees" searchParams={sp} />
      </Card>
    </>
  );
}
