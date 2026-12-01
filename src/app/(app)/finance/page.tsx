import { BreakdownBars, MonthlyBars } from '@/components/finance/MonthlyBars';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { getFinanceOverview } from '@/services/finance.service';
import { yearOptions } from '@/services/lookup.service';

export const metadata = { title: 'Tổng quan tài chính' };

export default async function FinanceOverviewPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('finance', 'manage');
  const sp = await searchParams;
  const year = Number(sp.year) || new Date().getFullYear();
  const data = await getFinanceOverview(year);

  const expenseByCategory = data.by_category
    .filter((c) => c.transaction_type === 'expense')
    .map((c) => ({ label: c.category_name, value: c.total }));
  const incomeByCategory = data.by_category
    .filter((c) => c.transaction_type === 'income')
    .map((c) => ({ label: c.category_name, value: c.total }));

  return (
    <>
      <PageHeader
        title="Tổng quan tài chính"
        description={`Số liệu thu chi năm ${year}`}
        actions={
          <>
            <LinkButton href="/finance/transactions/new" variant="secondary">
              + Ghi thu/chi
            </LinkButton>
            <LinkButton href={`/finance/transactions?from=${year}-01-01&to=${year}-12-31`}>Xem sổ thu chi</LinkButton>
          </>
        }
      />
      <Card flush className="mb-6">
        <FilterBar basePath="/finance" values={{ year: String(year) }} fields={[{ name: 'year', label: 'Năm', type: 'select', options: yearOptions() }]} />
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Tổng thu" value={formatCurrency(data.total_income)} tone="green" />
        <StatCard label="Tổng chi" value={formatCurrency(data.total_expense)} tone="red" />
        <StatCard label="Chênh lệch" value={formatCurrency(data.balance)} tone={data.balance >= 0 ? 'brand' : 'red'} />
        <StatCard
          label="Chi lương"
          value={formatCurrency(data.payroll_expense)}
          hint={data.total_expense > 0 ? `${Math.round((data.payroll_expense / data.total_expense) * 100)}% tổng chi` : undefined}
          tone="purple"
        />
        <StatCard
          label="Đề nghị chờ duyệt"
          value={data.pending_claims_count}
          hint={`${formatCurrency(data.pending_claims_amount)} · ${data.pending_advances_count} tạm ứng chờ duyệt`}
          href="/finance/expense-claims?status=pending"
          tone="yellow"
        />
      </div>

      <Card title="Thu chi theo tháng" className="mb-6">
        <MonthlyBars data={data.by_month.map((m) => ({ label: `T${Number(m.month.slice(5))}`, income: m.income, expense: m.expense }))} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Chi theo danh mục">
          <BreakdownBars items={expenseByCategory} tone="red" />
        </Card>
        <Card title="Chi theo phòng ban">
          <BreakdownBars items={data.by_department.map((d) => ({ label: d.department_name, value: d.total }))} tone="blue" />
        </Card>
        <Card title="Thu theo danh mục">
          <BreakdownBars items={incomeByCategory} tone="green" />
        </Card>
      </div>
    </>
  );
}
