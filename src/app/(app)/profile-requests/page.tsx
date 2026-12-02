import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { canReviewProfileRequests, changeKeys, changeLabel, listProfileRequests } from '@/services/profile-request.service';
import { toOptions } from '@/types';
import { PROFILE_REQUEST_STATUS_LABELS, type ProfileChangeRequestWithNames } from '@/types/selfservice';

export const metadata = { title: 'Yêu cầu cập nhật hồ sơ' };

export default async function ProfileRequestsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('profile_requests');
  const sp = await searchParams;
  const reviewer = canReviewProfileRequests(user);
  const result = await listProfileRequests(
    user,
    { status: sp.status ?? (reviewer && !sp.search ? 'pending' : undefined), search: sp.search },
    spNumber(sp.page, 1)!,
    parsePageSize(sp.per_page),
  );
  const hasPending = !reviewer && result.items.some((r) => r.status === 'pending');

  const columns: Column<ProfileChangeRequestWithNames>[] = [
    {
      key: 'id',
      header: 'Mã',
      render: (r) => (
        <Link href={`/profile-requests/${r.id}`} className="font-mono text-xs text-brand-700 hover:underline">
          #{r.id}
        </Link>
      ),
    },
    ...(reviewer
      ? [
          {
            key: 'employee_name',
            header: 'Nhân viên',
            render: (r: ProfileChangeRequestWithNames) => (
              <span>
                {r.employee_name} <span className="text-xs text-slate-400">{r.employee_code}</span>
              </span>
            ),
          },
          { key: 'department_name', header: 'Phòng ban' },
        ]
      : []),
    {
      key: 'changes',
      header: 'Nội dung thay đổi',
      render: (r) => {
        const keys = changeKeys(r.changes, r.dependents_changes);
        const labels = keys.map((k) => changeLabel(k, r.dependents_changes));
        return (
          <span className="text-sm text-slate-600" title={labels.join(', ')}>
            {labels.slice(0, 3).join(', ')}
            {labels.length > 3 && <span className="text-slate-400"> +{labels.length - 3}</span>}
          </span>
        );
      },
    },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={PROFILE_REQUEST_STATUS_LABELS} /> },
    { key: 'created_at', header: 'Gửi lúc', render: (r) => formatDateTime(r.created_at) },
    { key: 'reviewer_name', header: 'Người duyệt' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <LinkButton href={`/profile-requests/${r.id}`} variant="secondary" size="sm">
          {reviewer && r.status === 'pending' ? 'Xem & duyệt' : 'Xem'}
        </LinkButton>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Yêu cầu cập nhật hồ sơ"
        description={
          reviewer
            ? 'Đề nghị thay đổi thông tin cá nhân, cập nhật vào hồ sơ sau khi Nhân sự duyệt'
            : 'Đề nghị thay đổi thông tin cá nhân của bạn'
        }
        actions={
          user.employee_id &&
          (hasPending ? (
            <span className="text-sm text-amber-700">Bạn đang có một đề nghị chờ duyệt</span>
          ) : (
            <span data-tour="profile-requests-create">
              <LinkButton href="/profile-requests/new">+ Tạo đề nghị cập nhật</LinkButton>
            </span>
          ))
        }
      />
      <Card flush>
        <FilterBar
          basePath="/profile-requests"
          values={{ ...sp, status: sp.status ?? (reviewer && !sp.search ? 'pending' : undefined) }}
          fields={[
            ...(reviewer ? [{ name: 'search', label: 'Tìm nhân viên', type: 'search' as const, placeholder: 'Tên hoặc mã nhân viên' }] : []),
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(PROFILE_REQUEST_STATUS_LABELS) },
          ]}
        />
        <div data-tour="profile-requests-table">
          <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có đề nghị nào" />
        </div>
        <Pagination basePath="/profile-requests" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
