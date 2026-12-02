import Link from 'next/link';
import { ApprovalProgress } from '@/components/approval/ApprovalProgress';
import { ApprovalButtons } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ExportButtons } from '@/components/ui/ExportButtons';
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
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { listExpenseClaims } from '@/services/expense-claim.service';
import { expenseCategoryOptions } from '@/services/finance.service';
import { EXPENSE_CLAIM_STATUS_LABELS, toOptions, type ExpenseClaimWithNames } from '@/types';

export const metadata = { title: 'Đề nghị thanh toán' };

export default async function ExpenseClaimsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('finance');
  const sp = await searchParams;
  const [result, categories] = await Promise.all([
    listExpenseClaims(
      user,
      { status: sp.status, category_id: sp.category_id, from: sp.from, to: sp.to, search: sp.search },
      spNumber(sp.page, 1) ?? 1,
      parsePageSize(sp.per_page),
    ),
    expenseCategoryOptions('expense'),
  ]);
  const canManage = can(user.role, 'finance', 'manage');
  const pageTotal = result.items.reduce((s, r) => s + Number(r.amount), 0);
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([getDecidableRequestIds(user, 'expense_claim', ids), getApprovalProgressMap('expense_claim', ids)]);

  const columns: Column<ExpenseClaimWithNames>[] = [
    {
      key: 'claim_no',
      header: 'Số đề nghị',
      render: (r) => (
        <Link href={`/finance/expense-claims/${r.id}`} className="font-mono text-xs text-brand-700 hover:underline">
          {r.claim_no}
        </Link>
      ),
    },
    {
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          <p className="font-medium">{r.employee_name}</p>
          <p className="text-xs text-slate-500">{r.department_name ?? r.employee_code}</p>
        </div>
      ),
    },
    { key: 'title', header: 'Nội dung' },
    { key: 'category_name', header: 'Danh mục' },
    { key: 'expense_date', header: 'Ngày chi', render: (r) => formatDate(r.expense_date) },
    { key: 'amount', header: 'Số tiền', align: 'right', render: (r) => <span className="font-medium">{formatCurrency(r.amount)}</span> },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div className="space-y-0.5">
          <StatusBadge value={r.status} labels={EXPENSE_CLAIM_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const own = r.employee_id === user.employee_id;
        return (
          <div className="flex items-center justify-end gap-1">
            {r.status === 'pending' && decidable.has(r.id) && <ApprovalButtons endpoint={`/api/expense-claims/${r.id}/approve`} />}
            {r.status === 'approved' && canManage && (
              <LinkButton href={`/finance/expense-claims/${r.id}`} variant="success" size="sm">
                Thanh toán
              </LinkButton>
            )}
            {r.status === 'pending' && (own || canManage) && (
              <ActionMenu
                items={[
                  {
                    kind: 'delete',
                    endpoint: `/api/expense-claims/${r.id}`,
                    confirmTitle: 'Xóa đề nghị thanh toán',
                    confirmMessage: `Đề nghị thanh toán ${r.claim_no} (${formatCurrency(r.amount)}) sẽ bị xóa vĩnh viễn và rút khỏi quy trình duyệt. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Đề nghị thanh toán"
        description="Thanh toán chi phí công tác, mua sắm, tiếp khách"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/expense_claims" params={sp} />
            <LinkButton href="/finance/expense-claims/new">+ Tạo đề nghị</LinkButton>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/finance/expense-claims"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Số đề nghị, nội dung, nhân viên' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(EXPENSE_CLAIM_STATUS_LABELS) },
            { name: 'category_id', label: 'Danh mục', type: 'select', options: categories },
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
                <td colSpan={5} className="px-4 py-2.5 text-right text-sm">
                  Tổng trang này
                </td>
                <td className="px-4 py-2.5 text-right text-sm">{formatCurrency(pageTotal)}</td>
                <td colSpan={2} />
              </tr>
            ) : undefined
          }
        />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/finance/expense-claims" searchParams={sp} />
      </Card>
    </>
  );
}
