import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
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
import { listContracts } from '@/services/contract.service';
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  toOptions,
  type ContractStatus,
  type ContractType,
  type ContractWithEmployee,
} from '@/types';

export const metadata = { title: 'Hợp đồng lao động' };

function ExpireCell({ c }: { c: ContractWithEmployee }) {
  if (!c.end_date) return <span className="text-slate-500">Không thời hạn</span>;
  const warn = c.status === 'active' && c.days_to_expire !== null && c.days_to_expire <= 30;
  return (
    <span className={warn ? 'font-medium text-orange-600' : ''}>
      {formatDate(c.end_date)}
      {warn && c.days_to_expire !== null && c.days_to_expire >= 0 && <span className="ml-1 text-xs">(còn {c.days_to_expire} ngày)</span>}
    </span>
  );
}

export default async function ContractsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('contracts');
  const sp = await searchParams;
  const result = await listContracts(
    {
      search: sp.search,
      status: (sp.status || undefined) as ContractStatus | undefined,
      contract_type: (sp.contract_type || undefined) as ContractType | undefined,
      expiring_days: spNumber(sp.expiring_days),
    },
    spNumber(sp.page, 1),
    parsePageSize(sp.per_page),
  );
  const canManage = can(user.role, 'contracts', 'manage');

  const columns: Column<ContractWithEmployee>[] = [
    {
      key: 'contract_no',
      header: 'Số HĐ',
      render: (r) => (
        <Link href={`/contracts/${r.id}`} className="font-medium text-brand-700 hover:underline">
          {r.contract_no}
        </Link>
      ),
    },
    {
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          <Link href={`/employees/${r.employee_id}`} className="hover:underline">
            {r.employee_name}
          </Link>
          <p className="text-xs text-slate-500">
            {r.employee_code} · {r.department_name ?? '—'}
          </p>
        </div>
      ),
    },
    { key: 'contract_type', header: 'Loại', render: (r) => CONTRACT_TYPE_LABELS[r.contract_type] },
    { key: 'start_date', header: 'Bắt đầu', render: (r) => formatDate(r.start_date) },
    { key: 'end_date', header: 'Kết thúc', render: (r) => <ExpireCell c={r} /> },
    { key: 'base_salary', header: 'Lương', align: 'right', render: (r) => formatCurrency(r.base_salary) },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={CONTRACT_STATUS_LABELS} /> },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        r.status !== 'terminated' ? (
          <ActionMenu
            items={[
              { kind: 'link', label: 'Xem chi tiết', icon: 'view', href: `/contracts/${r.id}` },
              { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/contracts/${r.id}/edit` },
            ]}
          />
        ) : null,
    });
  }

  return (
    <>
      <PageHeader
        title="Hợp đồng lao động"
        description="Quản lý hợp đồng, theo dõi hợp đồng sắp hết hạn"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/contracts" params={sp} />
            {canManage && (
            <>
              <ActionButton
                endpoint="/api/contracts/refresh-status"
                size="md"
                confirmTitle="Cập nhật hợp đồng hết hạn"
                confirmMessage="Hệ thống sẽ chuyển các hợp đồng đã quá ngày kết thúc sang trạng thái hết hạn."
                confirmLabel="Cập nhật"
              >
                Cập nhật HĐ hết hạn
              </ActionButton>
              <LinkButton href="/contracts/new">+ Tạo hợp đồng</LinkButton>
            </>
            )}
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/contracts"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Số HĐ, tên hoặc mã NV' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(CONTRACT_STATUS_LABELS) },
            { name: 'contract_type', label: 'Loại HĐ', type: 'select', options: toOptions(CONTRACT_TYPE_LABELS) },
            {
              name: 'expiring_days',
              label: 'Sắp hết hạn',
              type: 'select',
              options: [
                { value: 30, label: 'Trong 30 ngày' },
                { value: 60, label: 'Trong 60 ngày' },
                { value: 90, label: 'Trong 90 ngày' },
              ],
            },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/contracts" searchParams={sp} />
      </Card>
    </>
  );
}
