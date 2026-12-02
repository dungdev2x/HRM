import { ExportButtons } from '@/components/ui/ExportButtons';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { expenseCategoryOptions, listTransactions, type TransactionFilter } from '@/services/finance.service';
import { departmentOptions } from '@/services/lookup.service';
import {
  CATEGORY_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  toOptions,
  TRANSACTION_REFERENCE_TYPE_LABELS,
  type FinanceTransactionWithNames,
} from '@/types';

export const metadata = { title: 'Sổ thu chi' };

export default async function TransactionsPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('finance', 'manage');
  const sp = await searchParams;
  const filter: TransactionFilter = {
    transaction_type: sp.transaction_type,
    category_id: sp.category_id,
    department_id: sp.department_id,
    reference_type: sp.reference_type,
    from: sp.from,
    to: sp.to,
    search: sp.search,
  };
  const [result, categories, departments] = await Promise.all([
    listTransactions(filter, spNumber(sp.page, 1) ?? 1, parsePageSize(sp.per_page)),
    expenseCategoryOptions(),
    departmentOptions(false),
  ]);

  const columns: Column<FinanceTransactionWithNames>[] = [
    { key: 'transaction_no', header: 'Số chứng từ', render: (r) => <span className="font-mono text-xs">{r.transaction_no}</span> },
    { key: 'transaction_date', header: 'Ngày', render: (r) => formatDate(r.transaction_date) },
    {
      key: 'transaction_type',
      header: 'Loại',
      render: (r) => <StatusBadge value={r.transaction_type} labels={CATEGORY_TYPE_LABELS} tones={{ income: 'green', expense: 'red' }} />,
    },
    { key: 'category_name', header: 'Danh mục' },
    {
      key: 'description',
      header: 'Diễn giải',
      className: 'max-w-sm',
      render: (r) => (
        <div>
          <p>{r.description ?? '—'}</p>
          <p className="text-xs text-slate-500">
            {[r.department_name, r.employee_name].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    { key: 'payment_method', header: 'Phương thức', render: (r) => PAYMENT_METHOD_LABELS[r.payment_method] },
    {
      key: 'amount',
      header: 'Số tiền',
      align: 'right',
      render: (r) => (
        <span className={`font-medium ${r.transaction_type === 'income' ? 'text-emerald-700' : 'text-red-600'}`}>
          {r.transaction_type === 'income' ? '+' : '-'}
          {formatCurrency(r.amount)}
        </span>
      ),
    },
    {
      key: 'reference_type',
      header: 'Nguồn',
      render: (r) => <Badge tone={r.reference_type === 'manual' ? 'gray' : 'blue'}>{TRANSACTION_REFERENCE_TYPE_LABELS[r.reference_type]}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        r.reference_type === 'manual' ? (
          <ActionMenu
            items={[
              { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/finance/transactions/${r.id}/edit` },
              { kind: 'separator' },
              {
                kind: 'delete',
                endpoint: `/api/finance-transactions/${r.id}`,
                confirmTitle: 'Xóa giao dịch',
                confirmMessage: `Giao dịch ${r.transaction_no} (${formatCurrency(r.amount)}) sẽ bị xóa vĩnh viễn khỏi sổ thu chi. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Sổ thu chi"
        description="Toàn bộ giao dịch thu, chi của công ty (gồm cả chi lương, thanh toán chi phí, tạm ứng)"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/finance_transactions" params={sp} />
            <LinkButton href="/finance/transactions/new">+ Ghi thu/chi</LinkButton>
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Tổng thu (theo bộ lọc)" value={formatCurrency(result.totals.total_income)} tone="green" />
        <StatCard label="Tổng chi (theo bộ lọc)" value={formatCurrency(result.totals.total_expense)} tone="red" />
        <StatCard label="Chênh lệch" value={formatCurrency(result.totals.balance)} tone={result.totals.balance >= 0 ? 'brand' : 'red'} />
      </div>
      <Card flush>
        <FilterBar
          basePath="/finance/transactions"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Số chứng từ, diễn giải' },
            { name: 'transaction_type', label: 'Loại', type: 'select', options: toOptions(CATEGORY_TYPE_LABELS) },
            { name: 'category_id', label: 'Danh mục', type: 'select', options: categories },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
            { name: 'reference_type', label: 'Nguồn', type: 'select', options: toOptions(TRANSACTION_REFERENCE_TYPE_LABELS) },
            { name: 'from', label: 'Từ ngày', type: 'date' },
            { name: 'to', label: 'Đến ngày', type: 'date' },
          ]}
        />
        <DataTable paginate={false}
          columns={columns}
          rows={result.items}
          rowKey={(r) => r.id}
          footer={
            result.items.length > 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-2.5 text-right text-sm">
                  Thu: <span className="text-emerald-700">{formatCurrency(result.totals.total_income)}</span> · Chi:{' '}
                  <span className="text-red-600">{formatCurrency(result.totals.total_expense)}</span>
                </td>
                <td className="px-4 py-2.5 text-right text-sm">{formatCurrency(result.totals.balance)}</td>
                <td colSpan={2} />
              </tr>
            ) : undefined
          }
        />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/finance/transactions" searchParams={sp} />
      </Card>
    </>
  );
}
