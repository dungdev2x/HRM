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
import { listSalaryAdvances } from '@/services/salary-advance.service';
import { SALARY_ADVANCE_STATUS_LABELS, toOptions, type SalaryAdvanceWithNames } from '@/types';

export const metadata = { title: 'Tạm ứng lương' };

export default async function SalaryAdvancesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('finance');
  const sp = await searchParams;
  const result = await listSalaryAdvances(
    user,
    { status: sp.status, from: sp.from, to: sp.to, search: sp.search },
    spNumber(sp.page, 1) ?? 1,
    parsePageSize(sp.per_page),
  );
  const canManage = can(user.role, 'finance', 'manage');
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([getDecidableRequestIds(user, 'salary_advance', ids), getApprovalProgressMap('salary_advance', ids)]);

  const columns: Column<SalaryAdvanceWithNames>[] = [
    {
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          <p className="font-medium">{r.employee_name}</p>
          <p className="text-xs text-slate-500">
            {r.employee_code}
            {r.department_name ? ` · ${r.department_name}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'request_date', header: 'Ngày đề nghị', render: (r) => formatDate(r.request_date) },
    { key: 'amount', header: 'Số tiền', align: 'right', render: (r) => <span className="font-medium">{formatCurrency(r.amount)}</span> },
    { key: 'reason', header: 'Lý do', className: 'max-w-xs' },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div>
          <StatusBadge value={r.status} labels={SALARY_ADVANCE_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
          {r.period_code && <p className="mt-0.5 text-xs text-slate-500">Kỳ lương {r.period_code}</p>}
          {r.reject_reason && <p className="mt-0.5 text-xs text-red-600">{r.reject_reason}</p>}
        </div>
      ),
    },
    { key: 'approver_name', header: 'Người duyệt' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          {r.status === 'pending' && decidable.has(r.id) && <ApprovalButtons endpoint={`/api/salary-advances/${r.id}/approve`} />}
          {r.status === 'pending' && (r.employee_id === user.employee_id || canManage) && (
            <ActionMenu
              items={[
                {
                  kind: 'delete',
                  endpoint: `/api/salary-advances/${r.id}`,
                  confirmTitle: 'Xóa đề nghị tạm ứng',
                  confirmMessage: `Đề nghị tạm ứng ${formatCurrency(r.amount)} của ${r.employee_name} sẽ bị xóa vĩnh viễn và rút khỏi quy trình duyệt. Thao tác này không thể hoàn tác.`,
                },
              ]}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Tạm ứng lương"
        description="Khoản tạm ứng đã duyệt sẽ được khấu trừ vào kỳ lương gần nhất"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/salary_advances" params={sp} />
            <LinkButton href="/finance/advances/new">+ Đề nghị tạm ứng</LinkButton>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/finance/advances"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên, mã nhân viên, lý do' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(SALARY_ADVANCE_STATUS_LABELS) },
            { name: 'from', label: 'Từ ngày', type: 'date' },
            { name: 'to', label: 'Đến ngày', type: 'date' },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/finance/advances" searchParams={sp} />
      </Card>
    </>
  );
}
