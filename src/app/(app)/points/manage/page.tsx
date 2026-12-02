import type { FormSection } from '@/components/ui/EntityForm';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { BooleanBadge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { employeeOptions } from '@/services/lookup.service';
import { listLedger, listRedemptions, listRewardItems } from '@/services/points.service';
import { POINT_SOURCE_LABELS, REDEMPTION_STATUS_LABELS, type RewardRedemption } from '@/types/points';

export const metadata = { title: 'Quản lý điểm & quà' };

const nf = (v: number): string => v.toLocaleString('vi-VN');

const REWARD_SECTIONS: FormSection[] = [
  {
    fields: [
      { name: 'name', label: 'Tên quà', type: 'text', required: true, colSpan: 2 },
      { name: 'points_cost', label: 'Số điểm cần đổi', type: 'number', required: true, min: 1, step: 1 },
      { name: 'stock', label: 'Tồn kho', type: 'number', min: 0, step: 1, helpText: 'Để trống = không giới hạn' },
      { name: 'description', label: 'Mô tả', type: 'textarea', rows: 2 },
      { name: 'image_url', label: 'Ảnh', type: 'file' },
      { name: 'sort_order', label: 'Thứ tự hiển thị', type: 'number', step: 1 },
      { name: 'is_active', label: 'Đang hiển thị', type: 'checkbox' },
    ],
  },
];

function RedemptionActions({ r }: { r: RewardRedemption }) {
  const endpoint = `/api/points/redemptions/${r.id}`;
  return (
    <div className="flex items-center justify-end gap-1">
      {r.status === 'pending' && (
        <ActionButton
          endpoint={endpoint}
          method="PUT"
          body={{ status: 'approved' }}
          variant="success"
          confirmTitle="Duyệt yêu cầu đổi quà"
          confirmMessage={`Yêu cầu đổi “${r.item_name}” (${nf(r.points_cost)} điểm) của ${r.employee_name} sẽ được duyệt.`}
          confirmLabel="Duyệt"
          tone="success"
        >
          Duyệt
        </ActionButton>
      )}
      {(r.status === 'pending' || r.status === 'approved') && (
        <>
          <ActionButton
            endpoint={endpoint}
            method="PUT"
            body={{ status: 'delivered' }}
            confirmTitle="Xác nhận đã trao quà"
            confirmMessage={`Quà “${r.item_name}” sẽ được ghi nhận là đã trao cho ${r.employee_name} và yêu cầu được đóng lại.`}
            confirmLabel="Đã trao quà"
            tone="success"
          >
            Đã trao
          </ActionButton>
          <ActionButton
            endpoint={endpoint}
            method="PUT"
            body={{ status: 'rejected' }}
            variant="danger"
            promptTitle="Từ chối yêu cầu đổi quà"
            confirmMessage={`Yêu cầu đổi “${r.item_name}” của ${r.employee_name} sẽ bị từ chối và ${nf(r.points_cost)} điểm được hoàn lại cho nhân viên.`}
            promptMessage="Lý do từ chối"
            confirmLabel="Từ chối"
            promptField="note"
            promptRequired
          >
            Từ chối
          </ActionButton>
        </>
      )}
    </div>
  );
}

export default async function PointsManagePage() {
  await requirePageAccess('points', 'manage');
  const [redemptions, items, ledger, employees] = await Promise.all([
    listRedemptions(),
    listRewardItems(false),
    listLedger(50),
    employeeOptions(),
  ]);
  const pending = redemptions.filter((r) => r.status === 'pending' || r.status === 'approved');

  return (
    <>
      <PageHeader
        title="Quản lý điểm & quà"
        breadcrumbs={[{ label: 'Điểm thưởng & quà', href: '/points' }, { label: 'Quản lý' }]}
        actions={
          <>
            <ActionButton endpoint="/api/points/sync" size="md">
              Tính điểm tự động ngay
            </ActionButton>
            <ModalForm
              triggerLabel="Cộng / trừ điểm"
              triggerVariant="secondary"
              title="Điều chỉnh điểm thủ công"
              description="Nhập số âm để trừ điểm. Nhân viên sẽ nhận được thông báo."
              size="md"
              endpoint="/api/points/adjust"
              method="POST"
              submitLabel="Lưu"
              sections={[
                {
                  fields: [
                    { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees, colSpan: 2 },
                    { name: 'points', label: 'Số điểm (+/-)', type: 'number', required: true, step: 1, colSpan: 2 },
                    { name: 'reason', label: 'Lý do', type: 'text', required: true, colSpan: 2 },
                  ],
                },
              ]}
            />
            <ExportButtons endpoint="/api/points/export" />
          </>
        }
      />

      <div className="space-y-6">
        <Card title={`Yêu cầu đổi quà cần xử lý (${pending.length})`} flush>
          <div data-tour="points-redemption-queue">
            <DataTable
              rows={redemptions}
              rowKey={(r) => r.id}
              emptyText="Chưa có yêu cầu đổi quà"
              columns={[
                { key: 'created_at', header: 'Thời gian', render: (r) => formatDateTime(r.created_at) },
                { key: 'employee_name', header: 'Nhân viên', render: (r) => `${r.employee_name} (${r.employee_code})` },
                { key: 'item_name', header: 'Quà' },
                { key: 'points_cost', header: 'Điểm', align: 'right', render: (r) => nf(r.points_cost) },
                { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={REDEMPTION_STATUS_LABELS} /> },
                { key: 'note', header: 'Ghi chú' },
                { key: 'handler_name', header: 'Người xử lý' },
                { key: 'actions', header: '', align: 'right', render: (r) => <RedemptionActions r={r} /> },
              ]}
            />
          </div>
        </Card>

        <Card
          title={`Danh mục quà (${items.length})`}
          flush
          actions={
            <ModalForm
              triggerLabel="+ Thêm quà"
              triggerSize="sm"
              title="Thêm quà vào danh mục"
              endpoint="/api/points/rewards"
              method="POST"
              initialValues={{ is_active: true, sort_order: 0 }}
              sections={REWARD_SECTIONS}
            />
          }
        >
          <DataTable
            rows={items}
            rowKey={(r) => r.id}
            emptyText="Chưa có quà"
            columns={[
              { key: 'name', header: 'Tên quà' },
              { key: 'points_cost', header: 'Điểm', align: 'right', render: (r) => nf(r.points_cost) },
              { key: 'stock', header: 'Tồn kho', align: 'right', render: (r) => (r.stock === null ? 'Không giới hạn' : nf(r.stock)) },
              { key: 'is_active', header: 'Hiển thị', render: (r) => <BooleanBadge value={r.is_active} yes="Đang hiển thị" no="Ẩn" /> },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (r) => (
                  <ActionMenu
                    items={[
                      {
                        kind: 'modal',
                        label: 'Chỉnh sửa',
                        icon: 'edit',
                        form: {
                          title: `Sửa quà: ${r.name}`,
                          endpoint: `/api/points/rewards/${r.id}`,
                          method: 'PUT',
                          initialValues: r as unknown as Record<string, unknown>,
                          sections: REWARD_SECTIONS,
                        },
                      },
                      { kind: 'separator' },
                      {
                        kind: 'delete',
                        endpoint: `/api/points/rewards/${r.id}`,
                        confirmTitle: 'Xóa quà',
                        confirmMessage: `Quà “${r.name}” sẽ bị xóa khỏi danh mục đổi quà. Thao tác này không thể hoàn tác.`,
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </Card>

        <Card title="Giao dịch điểm gần đây" flush>
          <DataTable
            rows={ledger}
            rowKey={(r) => r.id}
            columns={[
              { key: 'created_at', header: 'Thời gian', render: (r) => formatDateTime(r.created_at) },
              { key: 'employee_name', header: 'Nhân viên', render: (r) => `${r.employee_name} (${r.employee_code})` },
              { key: 'source_type', header: 'Nguồn', render: (r) => POINT_SOURCE_LABELS[r.source_type] },
              { key: 'reason', header: 'Nội dung' },
              {
                key: 'points',
                header: 'Điểm',
                align: 'right',
                render: (r) => (
                  <span className={`font-semibold tabular-nums ${r.points > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {r.points > 0 ? '+' : ''}
                    {nf(r.points)}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
