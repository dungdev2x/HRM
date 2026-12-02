import { ExportButtons } from '@/components/ui/ExportButtons';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { listBudgets } from '@/services/finance.service';
import { departmentOptions, yearOptions } from '@/services/lookup.service';
import type { DepartmentBudgetWithUsage } from '@/types';

export const metadata = { title: 'Ngân sách phòng ban' };

export default async function BudgetsPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('finance', 'manage');
  const sp = await searchParams;
  const year = Number(sp.year) || new Date().getFullYear();
  const [rows, departments] = await Promise.all([listBudgets({ year, department_id: sp.department_id }), departmentOptions()]);
  const totalBudget = rows.reduce((s, r) => s + Number(r.amount), 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent_amount, 0);

  const columns: Column<DepartmentBudgetWithUsage>[] = [
    { key: 'department_name', header: 'Phòng ban', render: (r) => <span className="font-medium">{r.department_name}</span> },
    { key: 'category_name', header: 'Danh mục', render: (r) => r.category_name ?? <span className="text-slate-400">Tất cả khoản chi</span> },
    { key: 'period', header: 'Kỳ', render: (r) => (r.month ? `Tháng ${r.month}/${r.year}` : `Cả năm ${r.year}`) },
    { key: 'amount', header: 'Ngân sách', align: 'right', render: (r) => formatCurrency(r.amount) },
    {
      key: 'spent_amount',
      header: 'Đã chi',
      align: 'right',
      render: (r) => <span className={r.usage_percent > 100 ? 'font-semibold text-red-600' : ''}>{formatCurrency(r.spent_amount)}</span>,
    },
    {
      key: 'remaining',
      header: 'Còn lại',
      align: 'right',
      render: (r) => {
        const remaining = Number(r.amount) - r.spent_amount;
        return <span className={remaining < 0 ? 'font-semibold text-red-600' : 'text-emerald-700'}>{formatCurrency(remaining)}</span>;
      },
    },
    {
      key: 'usage_percent',
      header: 'Mức sử dụng',
      className: 'w-48',
      render: (r) => (
        <div>
          <ProgressBar value={r.usage_percent} tone={r.usage_percent > 100 ? 'red' : r.usage_percent >= 80 ? 'yellow' : 'green'} />
          {r.usage_percent > 100 && <p className="mt-0.5 text-xs font-medium text-red-600">Vượt ngân sách {Math.round(r.usage_percent - 100)}%</p>}
        </div>
      ),
    },
    { key: 'note', header: 'Ghi chú' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/finance/budgets/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/department-budgets/${r.id}`,
              confirmTitle: 'Xóa ngân sách',
              confirmMessage: `Ngân sách ${r.month ? `tháng ${r.month}/${r.year}` : `năm ${r.year}`} của ${r.department_name} sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Ngân sách phòng ban"
        description="Theo dõi ngân sách và chi tiêu thực tế (từ sổ thu chi) của từng phòng ban"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/department_budgets" params={sp} />
            <LinkButton href="/finance/budgets/new">+ Lập ngân sách</LinkButton>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/finance/budgets"
          values={{ ...sp, year: String(year) }}
          fields={[
            { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
          ]}
        />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyText="Chưa lập ngân sách cho năm này"
          footer={
            rows.length > 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-2.5 text-right text-sm">
                  Tổng cộng
                </td>
                <td className="px-4 py-2.5 text-right text-sm">{formatCurrency(totalBudget)}</td>
                <td className="px-4 py-2.5 text-right text-sm">{formatCurrency(totalSpent)}</td>
                <td className="px-4 py-2.5 text-right text-sm">{formatCurrency(totalBudget - totalSpent)}</td>
                <td colSpan={3} />
              </tr>
            ) : undefined
          }
        />
      </Card>
    </>
  );
}
