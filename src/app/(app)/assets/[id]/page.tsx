import { redirect } from 'next/navigation';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, label, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { calculateDepreciation, getAsset, getAssetCategory, listAssetAssignments } from '@/services/asset.service';
import { employeeOptions } from '@/services/lookup.service';
import { ASSET_CONDITION_LABELS, ASSET_STATUS_LABELS } from '@/types';
import { assignSections, returnSections } from '../form-config';

export const metadata = { title: 'Chi tiết tài sản' };

export default async function AssetDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('assets');
  const { id } = await params;
  const asset = await findOr404(getAsset(Number(id)));
  const canManage = can(user.role, 'assets', 'manage');
  if (!canManage && asset.current_holder_id !== user.employee_id) redirect('/forbidden');

  const [history, category, employees] = await Promise.all([
    listAssetAssignments({ asset_id: asset.id }),
    asset.category_id ? getAssetCategory(asset.category_id) : Promise.resolve(null),
    canManage && asset.status === 'available' ? employeeOptions() : Promise.resolve([]),
  ]);
  const depreciation = calculateDepreciation(asset.purchase_price, asset.purchase_date, category?.depreciation_months ?? null);
  const visibleHistory = canManage ? history : history.filter((h) => h.employee_id === user.employee_id);

  return (
    <>
      <PageHeader
        title={asset.name}
        description={`Mã tài sản: ${asset.asset_code}`}
        breadcrumbs={[{ label: 'Tài sản', href: '/assets' }, { label: asset.asset_code }]}
        actions={
          canManage && (
            <>
              {asset.status === 'available' && (
                <ModalForm
                  triggerLabel="Cấp phát"
                  title="Cấp phát tài sản"
                  description={`${asset.asset_code} · ${asset.name}`}
                  size="md"
                  sections={assignSections(employees)}
                  initialValues={{ assigned_date: todayString(), condition_on_assign: asset.asset_condition }}
                  endpoint={`/api/assets/${asset.id}/assign`}
                  method="POST"
                  submitLabel="Cấp phát"
                />
              )}
              {asset.status === 'assigned' && (
                <ModalForm
                  triggerLabel="Thu hồi"
                  title="Thu hồi tài sản"
                  description={`${asset.asset_code} · đang giao cho ${asset.holder_name ?? ''}`}
                  size="md"
                  sections={returnSections()}
                  initialValues={{ returned_date: todayString(), condition_on_return: asset.asset_condition }}
                  endpoint={`/api/assets/${asset.id}/return`}
                  method="POST"
                  submitLabel="Thu hồi"
                />
              )}
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/assets/${asset.id}/edit` },
                  { kind: 'separator' },
                  asset.status !== 'assigned' && {
                    kind: 'delete',
                    endpoint: `/api/assets/${asset.id}`,
                    redirectTo: '/assets',
                    confirmTitle: 'Xóa tài sản',
                    confirmMessage: `Tài sản “${asset.asset_code} · ${asset.name}” sẽ bị xóa vĩnh viễn cùng lịch sử cấp phát. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            </>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Thông tin tài sản">
            <DescriptionList
              items={[
                { label: 'Loại tài sản', value: asset.category_name },
                { label: 'Phòng ban quản lý', value: asset.department_name },
                { label: 'Hãng, model', value: [asset.brand, asset.model].filter(Boolean).join(' / ') },
                { label: 'Số serial', value: asset.serial_no },
                { label: 'Trạng thái', value: <StatusBadge value={asset.status} labels={ASSET_STATUS_LABELS} /> },
                { label: 'Tình trạng', value: label(ASSET_CONDITION_LABELS, asset.asset_condition) },
                { label: 'Người đang giữ', value: asset.holder_name ? `${asset.holder_name} (${asset.holder_code})` : null },
                { label: 'Ngày mua', value: formatDate(asset.purchase_date) },
                { label: 'Giá mua', value: formatCurrency(asset.purchase_price) },
                { label: 'Nhà cung cấp', value: asset.supplier },
                { label: 'Bảo hành đến', value: formatDate(asset.warranty_until) },
                { label: 'Ghi chú', value: asset.note, full: true },
              ]}
            />
          </Card>
          <Card title={`Lịch sử cấp phát (${visibleHistory.length})`} flush>
            <DataTable
              rows={visibleHistory}
              rowKey={(r) => r.id}
              emptyText="Chưa có lịch sử cấp phát"
              columns={[
                { key: 'employee_name', header: 'Nhân viên', render: (r) => `${r.employee_name} (${r.employee_code})` },
                { key: 'assigned_date', header: 'Ngày cấp', render: (r) => formatDate(r.assigned_date) },
                { key: 'expected_return_date', header: 'Dự kiến trả', render: (r) => formatDate(r.expected_return_date) },
                {
                  key: 'returned_date',
                  header: 'Ngày trả',
                  render: (r) => (r.returned_date ? formatDate(r.returned_date) : <span className="text-brand-700">Đang giữ</span>),
                },
                { key: 'condition_on_assign', header: 'Khi giao', render: (r) => ASSET_CONDITION_LABELS[r.condition_on_assign] },
                { key: 'condition_on_return', header: 'Khi nhận lại', render: (r) => label(ASSET_CONDITION_LABELS, r.condition_on_return) },
                { key: 'note', header: 'Ghi chú' },
              ]}
            />
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Khấu hao">
            {depreciation ? (
              <DescriptionList
                columns={2}
                items={[
                  { label: 'Thời gian khấu hao', value: `${depreciation.depreciation_months} tháng` },
                  { label: 'Đã sử dụng', value: `${depreciation.months_used} tháng` },
                  { label: 'Khấu hao mỗi tháng', value: formatCurrency(depreciation.monthly_depreciation) },
                  { label: 'Lũy kế', value: formatCurrency(depreciation.accumulated_depreciation) },
                  {
                    label: 'Giá trị còn lại',
                    value: <span className="text-lg font-semibold">{formatCurrency(depreciation.current_value)}</span>,
                    full: true,
                  },
                ]}
              />
            ) : (
              <p className="text-sm text-slate-500">Cần nhập giá mua, ngày mua và số tháng khấu hao của loại tài sản để tính giá trị còn lại.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
