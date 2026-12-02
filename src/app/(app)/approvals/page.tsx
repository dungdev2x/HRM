import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, todayString } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { INBOX_DECIDABLE_TYPES } from '@/services/approval-dispatch.service';
import { getPendingForUser } from '@/services/approval-engine.service';
import { activeUserOptions, listDelegations } from '@/services/approval-workflow.service';
import { APPROVAL_REQUEST_TYPE_LABELS } from '@/types/approval';
import { delegationFormSections, REQUEST_TYPE_OPTIONS } from './delegation-form';
import { InboxTable } from './InboxTable';

export const metadata = { title: 'Hộp duyệt' };

export default async function ApprovalsInboxPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('approvals');
  const sp = await searchParams;
  const canManage = can(user.role, 'approvals', 'manage');
  const today = todayString();
  const [items, delegations, users] = await Promise.all([
    getPendingForUser(user, { request_type: sp.request_type, search: sp.search }),
    listDelegations(user),
    activeUserOptions(),
  ]);
  const usersExceptMe = users.filter((u) => u.value !== user.id);

  return (
    <>
      <PageHeader
        title="Hộp duyệt"
        description="Các đơn đang chờ bạn duyệt (kể cả đơn được ủy quyền duyệt thay). Chọn nhiều đơn để duyệt cùng lúc."
        actions={
          <>
            <span data-tour="approvals-delegate">
              <ModalForm
                triggerLabel="Ủy quyền duyệt khi vắng mặt"
                triggerVariant="secondary"
                title="Ủy quyền duyệt"
                description="Trong khoảng thời gian này, người được chọn sẽ thấy và duyệt thay các đơn đang chờ bạn."
                size="md"
                sections={delegationFormSections(canManage ? users : usersExceptMe, canManage)}
                initialValues={{ start_date: today, end_date: today }}
                endpoint="/api/approval-delegations"
                method="POST"
                submitLabel="Tạo ủy quyền"
              />
            </span>
            {canManage && (
              <LinkButton href="/approvals/workflows" variant="secondary">
                Cấu hình luồng duyệt
              </LinkButton>
            )}
          </>
        }
      />
      <div className="space-y-6">
        <Card flush title={`Đang chờ bạn duyệt (${items.length})`}>
          <FilterBar
            basePath="/approvals"
            values={sp}
            fields={[
              { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên, mã nhân viên, nội dung' },
              { name: 'request_type', label: 'Loại đơn', type: 'select', options: REQUEST_TYPE_OPTIONS },
            ]}
          />
          <InboxTable items={items} decidableTypes={INBOX_DECIDABLE_TYPES} />
        </Card>

        <Card
          flush
          title={canManage ? 'Ủy quyền duyệt (toàn hệ thống)' : 'Ủy quyền duyệt của tôi'}
          actions={
            <LinkButton href="/approvals/delegations" variant="ghost" size="sm">
              Quản lý ủy quyền & lịch sử duyệt thay →
            </LinkButton>
          }
        >
          <div data-tour="approvals-delegations">
            <DataTable
              rows={delegations}
              rowKey={(d) => d.id}
              emptyText="Chưa có ủy quyền nào"
              columns={[
                { key: 'from_user_name', header: 'Người ủy quyền' },
                { key: 'to_user_name', header: 'Người duyệt thay' },
                { key: 'period', header: 'Thời gian', render: (d) => `${formatDate(d.start_date)} → ${formatDate(d.end_date)}` },
                {
                  key: 'request_types',
                  header: 'Loại đơn',
                  render: (d) => (d.request_types?.length ? d.request_types.map((t) => APPROVAL_REQUEST_TYPE_LABELS[t]).join(', ') : 'Tất cả'),
                },
                { key: 'reason', header: 'Lý do' },
                {
                  key: 'state',
                  header: 'Trạng thái',
                  render: (d) =>
                    !d.is_active ? (
                      <Badge tone="gray">Đã thu hồi</Badge>
                    ) : d.end_date < today ? (
                      <Badge tone="gray">Hết hạn</Badge>
                    ) : d.start_date > today ? (
                      <Badge tone="blue">Sắp hiệu lực</Badge>
                    ) : (
                      <Badge tone="green">Đang hiệu lực</Badge>
                    ),
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (d) =>
                    d.is_active && d.end_date >= today && (d.from_user_id === user.id || canManage) ? (
                      <ActionMenu
                        items={[
                          {
                            kind: 'delete',
                            label: 'Thu hồi ủy quyền',
                            icon: 'close',
                            endpoint: `/api/approval-delegations/${d.id}`,
                            confirmTitle: 'Thu hồi ủy quyền duyệt',
                            confirmMessage: `${d.to_user_name ?? 'Người được ủy quyền'} sẽ không còn duyệt thay các đơn từ thời điểm này. Thao tác này không thể hoàn tác.`,
                          },
                        ]}
                      />
                    ) : null,
                },
              ]}
            />
          </div>
        </Card>
      </div>
    </>
  );
}
