import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard, TabNav } from '@/components/ui/misc';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime, todayString } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { approvalLink } from '@/services/approval-engine.service';
import { activeUserOptions, listDelegatedDecisions, listDelegations, type DelegationStatusFilter } from '@/services/approval-workflow.service';
import { APPROVAL_REQUEST_TYPE_LABELS, type ApprovalDelegationWithNames } from '@/types/approval';
import { delegationFormSections } from '../delegation-form';

export const metadata = { title: 'Ủy quyền duyệt' };

const STATUS_OPTIONS = [
  { value: 'active', label: 'Đang hiệu lực' },
  { value: 'upcoming', label: 'Sắp hiệu lực' },
  { value: 'ended', label: 'Đã kết thúc / thu hồi' },
];

function DelegationState({ d, today }: { d: ApprovalDelegationWithNames; today: string }) {
  if (!d.is_active) return <Badge tone="gray">Đã thu hồi</Badge>;
  if (d.end_date < today) return <Badge tone="gray">Hết hạn</Badge>;
  if (d.start_date > today) return <Badge tone="blue">Sắp hiệu lực</Badge>;
  return <Badge tone="green">Đang hiệu lực</Badge>;
}

/**
 * Uy quyen duyet: moi nguoi tu uy quyen duyet khi vang mat; quan tri (approvals:manage) xem va tao cho toan he thong.
 * Trong thoi gian hieu luc, don dang cho nguoi uy quyen hien trong Hop duyet cua nguoi duoc uy quyen;
 * quyet dinh duoc ghi "Duyệt thay" kem ten nguoi duyet goc.
 */
export default async function DelegationsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('approvals');
  const sp = await searchParams;
  const canManage = can(user.role, 'approvals', 'manage');
  const scope = canManage && sp.scope === 'all' ? 'all' : 'mine';
  const status = STATUS_OPTIONS.some((o) => o.value === sp.status) ? (sp.status as DelegationStatusFilter) : undefined;
  const today = todayString();
  const [delegations, myActive, decisions, users] = await Promise.all([
    listDelegations(user, { scope, status }),
    listDelegations(user, { scope: 'mine', status: 'active' }),
    listDelegatedDecisions(user, scope),
    activeUserOptions(),
  ]);
  const usersExceptMe = users.filter((u) => u.value !== user.id);
  const activeOut = myActive.filter((d) => d.from_user_id === user.id).length;
  const activeIn = myActive.filter((d) => d.to_user_id === user.id).length;
  const tabHref = (s: string): string => `/approvals/delegations?scope=${s}${status ? `&status=${status}` : ''}`;

  return (
    <>
      <PageHeader
        title="Ủy quyền duyệt"
        description="Khi vắng mặt, ủy quyền cho người khác duyệt thay các đơn đang chờ bạn. Mọi quyết định duyệt thay đều được ghi lại kèm tên người ủy quyền."
        breadcrumbs={[{ label: 'Hộp duyệt', href: '/approvals' }, { label: 'Ủy quyền duyệt' }]}
        actions={
          <ModalForm
            triggerLabel="+ Tạo ủy quyền"
            title="Ủy quyền duyệt"
            description="Trong khoảng thời gian này, người được chọn sẽ thấy và duyệt thay các đơn đang chờ bạn (hoặc người vắng mặt được chọn)."
            size="md"
            sections={delegationFormSections(canManage ? users : usersExceptMe, canManage)}
            initialValues={{ start_date: today, end_date: today }}
            endpoint="/api/approval-delegations"
            method="POST"
            submitLabel="Tạo ủy quyền"
          />
        }
      />

      {canManage && (
        <TabNav
          tabs={[
            { href: tabHref('mine'), label: 'Của tôi', active: scope === 'mine' },
            { href: tabHref('all'), label: 'Toàn hệ thống', active: scope === 'all' },
          ]}
        />
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Tôi đang ủy quyền" value={activeOut} />
        <StatCard label="Tôi đang duyệt thay cho" value={activeIn} />
        <StatCard label="Quyết định duyệt thay gần đây" value={decisions.length} />
      </div>

      <div className="space-y-6">
        <Card flush title={scope === 'all' ? 'Ủy quyền trong toàn hệ thống' : 'Ủy quyền liên quan tới tôi'}>
          <FilterBar
            basePath="/approvals/delegations"
            values={sp}
            hidden={scope === 'all' ? { scope: 'all' } : {}}
            fields={[{ name: 'status', label: 'Trạng thái', type: 'select', options: STATUS_OPTIONS }]}
          />
          <DataTable
            rows={delegations}
            rowKey={(d) => d.id}
            emptyText="Chưa có ủy quyền nào"
            columns={[
              {
                key: 'from_user_name',
                header: 'Người ủy quyền',
                render: (d) => (
                  <span className={d.from_user_id === user.id ? 'font-medium text-slate-900' : ''}>
                    {d.from_user_name}
                    {d.from_user_id === user.id && <span className="text-xs text-slate-400"> (bạn)</span>}
                  </span>
                ),
              },
              {
                key: 'to_user_name',
                header: 'Người duyệt thay',
                render: (d) => (
                  <span className={d.to_user_id === user.id ? 'font-medium text-slate-900' : ''}>
                    {d.to_user_name}
                    {d.to_user_id === user.id && <span className="text-xs text-slate-400"> (bạn)</span>}
                  </span>
                ),
              },
              { key: 'period', header: 'Thời gian', render: (d) => `${formatDate(d.start_date)} → ${formatDate(d.end_date)}` },
              {
                key: 'request_types',
                header: 'Loại đơn',
                render: (d) => (d.request_types?.length ? d.request_types.map((t) => APPROVAL_REQUEST_TYPE_LABELS[t]).join(', ') : 'Tất cả'),
              },
              { key: 'reason', header: 'Lý do', render: (d) => d.reason ?? <span className="text-slate-300">—</span> },
              { key: 'state', header: 'Trạng thái', render: (d) => <DelegationState d={d} today={today} /> },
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
                          confirmMessage: `${d.to_user_name} sẽ không còn duyệt thay ${d.from_user_name} kể từ thời điểm này. Thao tác này không thể hoàn tác.`,
                        },
                      ]}
                    />
                  ) : null,
              },
            ]}
          />
        </Card>

        <Card flush title="Lịch sử duyệt thay">
          <DataTable
            rows={decisions}
            rowKey={(r) => r.id}
            emptyText="Chưa có quyết định duyệt thay nào"
            columns={[
              { key: 'acted_at', header: 'Thời điểm', render: (r) => formatDateTime(r.acted_at) },
              {
                key: 'request',
                header: 'Đơn',
                render: (r) => (
                  <Link href={approvalLink(r.request_type, r.request_id)} className="text-brand-700 hover:underline">
                    {APPROVAL_REQUEST_TYPE_LABELS[r.request_type]} #{r.request_id}
                  </Link>
                ),
              },
              { key: 'step_order', header: 'Bước', render: (r) => `Bước ${r.step_order}` },
              {
                key: 'action',
                header: 'Quyết định',
                render: (r) => (r.action === 'approved' ? <Badge tone="green">Đã duyệt</Badge> : <Badge tone="red">Từ chối</Badge>),
              },
              {
                key: 'who',
                header: 'Người thực hiện',
                render: (r) => (
                  <span>
                    {r.acted_by_name} <span className="rounded bg-violet-50 px-1 text-xs text-violet-700">Duyệt thay</span> {r.approver_name}
                  </span>
                ),
              },
              { key: 'comment', header: 'Ghi chú', render: (r) => r.comment ?? <span className="text-slate-300">—</span> },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
