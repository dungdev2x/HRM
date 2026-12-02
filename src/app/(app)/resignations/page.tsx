import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { ApprovalProgress } from '@/components/approval/ApprovalProgress';
import { ActionButton, ApprovalButtons } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { getAccessScope } from '@/lib/scope';
import { getApprovalProgressMap, getDecidableRequestIds } from '@/services/approval-engine.service';
import { listResignations } from '@/services/resignation.service';
import { RESIGNATION_STATUS_LABELS, toOptions, type ResignationRequestWithNames, type ResignationStatus } from '@/types';

export const metadata = { title: 'Nghỉ việc' };

export default async function ResignationsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('resignations');
  const sp = await searchParams;
  const scope = await getAccessScope(user, 'resignations');
  const result = await listResignations(
    { search: sp.search, status: (sp.status || undefined) as ResignationStatus | undefined },
    scope,
    spNumber(sp.page, 1),
    parsePageSize(sp.per_page),
  );
  const ids = result.items.map((r) => r.id);
  const [decidable, progress] = await Promise.all([getDecidableRequestIds(user, 'resignation', ids), getApprovalProgressMap('resignation', ids)]);
  const canManage = can(user.role, 'resignations', 'manage');
  const canViewEmployees = can(user.role, 'employees');

  const columns: Column<ResignationRequestWithNames>[] = [
    {
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          {canViewEmployees ? (
            <Link className="font-medium text-brand-700 hover:underline" href={`/employees/${r.employee_id}`}>
              {r.employee_name}
            </Link>
          ) : (
            <span className="font-medium">{r.employee_name}</span>
          )}
          <p className="text-xs text-slate-500">
            {r.employee_code} · {r.department_name ?? '—'}
          </p>
        </div>
      ),
    },
    { key: 'submitted_date', header: 'Ngày nộp', render: (r) => formatDate(r.submitted_date) },
    {
      key: 'last_day',
      header: 'Ngày làm cuối',
      render: (r) => (
        <div>
          {formatDate(r.approved_last_day ?? r.expected_last_day)}
          {r.approved_last_day && r.approved_last_day !== r.expected_last_day && (
            <p className="text-xs text-slate-500">Dự kiến: {formatDate(r.expected_last_day)}</p>
          )}
        </div>
      ),
    },
    { key: 'reason', header: 'Lý do', render: (r) => <span className="line-clamp-2 max-w-xs">{r.reason}</span> },
    { key: 'handover_name', header: 'Bàn giao cho' },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <div>
          <StatusBadge value={r.status} labels={RESIGNATION_STATUS_LABELS} />
          {r.status === 'pending' && <ApprovalProgress progress={progress.get(r.id)} />}
          {r.reject_reason && <p className="mt-1 text-xs text-red-600">{r.reject_reason}</p>}
          {r.approver_name && <p className="mt-1 text-xs text-slate-500">bởi {r.approver_name}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const isOwner = r.employee_id === user.employee_id;
        return (
          <div className="flex flex-wrap justify-end gap-1">
            {r.status === 'pending' && decidable.has(r.id) && <ApprovalButtons endpoint={`/api/resignations/${r.id}/approve`} />}
            {r.status === 'approved' && canManage && (
              <ActionButton
                endpoint={`/api/resignations/${r.id}/complete`}
                variant="primary"
                body={{ assets_returned: true, final_settlement_done: true }}
                confirmTitle="Hoàn tất thủ tục nghỉ việc"
                confirmMessage="Hồ sơ nhân viên sẽ chuyển sang “Đã nghỉ việc” và tài khoản đăng nhập bị khóa."
              >
                Hoàn tất
              </ActionButton>
            )}
            {['pending', 'approved'].includes(r.status) && (isOwner || canManage) && (
              <ActionButton endpoint={`/api/resignations/${r.id}/cancel`} confirmTitle="Hủy đơn nghỉ việc" confirmMessage="Đơn sẽ chuyển sang trạng thái đã hủy và không được xử lý tiếp.">
                Hủy
              </ActionButton>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Nghỉ việc"
        description="Đơn xin nghỉ việc và thủ tục bàn giao"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/resignations" params={sp} />
            <LinkButton href="/resignations/new">+ Tạo đơn nghỉ việc</LinkButton>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/resignations"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(RESIGNATION_STATUS_LABELS) },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/resignations" searchParams={sp} />
      </Card>
    </>
  );
}
