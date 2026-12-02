import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { ModalForm } from '@/components/ui/ModalForm';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { monthOptions, yearOptions } from '@/services/lookup.service';
import { listPeriods } from '@/services/payroll.service';
import { toOptions } from '@/types';
import { PAYROLL_PERIOD_STATUS_LABELS, type PayrollPeriodWithStats } from '@/types/payroll';
import { payrollPeriodFormSections } from './form-config';

export const metadata = { title: 'Kỳ lương' };

export default async function PayrollPeriodsPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('payroll', 'manage');
  const sp = await searchParams;
  const result = await listPeriods({
    year: spNumber(sp.year),
    status: sp.status,
    page: spNumber(sp.page, 1) ?? 1,
    pageSize: parsePageSize(sp.per_page),
  });
  const now = new Date();

  const columns: Column<PayrollPeriodWithStats>[] = [
    {
      key: 'code',
      header: 'Kỳ lương',
      render: (r) => (
        <Link href={`/payroll/${r.id}`} className="font-medium text-brand-700 hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: 'range', header: 'Thời gian', render: (r) => `${formatDate(r.start_date)} - ${formatDate(r.end_date)}` },
    { key: 'standard_work_days', header: 'Công chuẩn', align: 'right' },
    { key: 'payslip_count', header: 'Số phiếu', align: 'right' },
    { key: 'total_gross', header: 'Tổng thu nhập', align: 'right', render: (r) => formatCurrency(r.total_gross) },
    { key: 'total_net', header: 'Tổng thực lĩnh', align: 'right', render: (r) => formatCurrency(r.total_net) },
    { key: 'total_employer_cost', header: 'Chi phí DN', align: 'right', render: (r) => formatCurrency(r.total_employer_cost) },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={PAYROLL_PERIOD_STATUS_LABELS} /> },
    { key: 'calculated_at', header: 'Tính lúc', render: (r) => formatDateTime(r.calculated_at) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Xem chi tiết', icon: 'view', href: `/payroll/${r.id}` },
            { kind: 'separator' },
            (r.status === 'draft' || r.status === 'calculated') && {
              kind: 'delete',
              endpoint: `/api/payroll-periods/${r.id}`,
              confirmTitle: 'Xóa kỳ lương',
              confirmMessage: `Kỳ lương “${r.name}” sẽ bị xóa vĩnh viễn cùng các phiếu lương liên quan. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Kỳ lương"
        description="Tạo kỳ lương, tính lương tự động từ chấm công, nghỉ phép, tăng ca, phụ cấp"
        actions={
          <>
          <ExportButtons endpoint="/api/exports/payroll_periods" params={sp} />
          <ModalForm
            triggerLabel="+ Tạo kỳ lương"
            title="Tạo kỳ lương mới"
            description="Sau khi tạo, vào kỳ lương và bấm “Tính lương” để sinh phiếu lương."
            sections={payrollPeriodFormSections(yearOptions(), monthOptions())}
            initialValues={{ year: now.getFullYear(), month: now.getMonth() + 1 }}
            endpoint="/api/payroll-periods"
            method="POST"
            redirectTo="/payroll/:id"
            submitLabel="Tạo kỳ lương"
          />
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/payroll"
          values={sp}
          fields={[
            { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(PAYROLL_PERIOD_STATUS_LABELS) },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có kỳ lương nào" />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/payroll" searchParams={sp} />
      </Card>
    </>
  );
}
