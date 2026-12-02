import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { SegmentedNav, StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { assetCategoryOptions, assetStatusCounts, listAssets } from '@/services/asset.service';
import { departmentOptions } from '@/services/lookup.service';
import { ASSET_CONDITION_LABELS, ASSET_STATUS_LABELS, toOptions, type AssetWithNames } from '@/types';

export const metadata = { title: 'Tài sản' };

export default async function AssetsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('assets');
  const sp = await searchParams;
  const canManage = can(user.role, 'assets', 'manage');
  const mine = !canManage || sp.mine === '1';
  const page = spNumber(sp.page, 1) ?? 1;

  const [result, categories, departments, counts] = await Promise.all([
    listAssets(
      mine
        ? { holder_id: user.employee_id ?? -1, search: sp.search }
        : { search: sp.search, status: sp.status, category_id: sp.category_id, department_id: sp.department_id },
      page,
      parsePageSize(sp.per_page),
    ),
    canManage ? assetCategoryOptions() : Promise.resolve([]),
    canManage ? departmentOptions(false) : Promise.resolve([]),
    canManage ? assetStatusCounts() : Promise.resolve(null),
  ]);

  const columns: Column<AssetWithNames>[] = [
    {
      key: 'asset_code',
      header: 'Mã',
      render: (r) => (
        <Link href={`/assets/${r.id}`} className="font-mono text-xs text-brand-700 hover:underline">
          {r.asset_code}
        </Link>
      ),
    },
    {
      key: 'name',
      header: 'Tên tài sản',
      render: (r) => (
        <div>
          <Link href={`/assets/${r.id}`} className="font-medium hover:underline">
            {r.name}
          </Link>
          <p className="text-xs text-slate-500">{[r.brand, r.model, r.serial_no].filter(Boolean).join(' · ') || '—'}</p>
        </div>
      ),
    },
    { key: 'category_name', header: 'Loại' },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={ASSET_STATUS_LABELS} /> },
    { key: 'asset_condition', header: 'Tình trạng', render: (r) => ASSET_CONDITION_LABELS[r.asset_condition] },
  ];
  if (!mine) {
    columns.push(
      { key: 'holder_name', header: 'Người đang giữ', render: (r) => (r.holder_name ? `${r.holder_name} (${r.holder_code})` : '—') },
      { key: 'department_name', header: 'Phòng ban' },
      { key: 'purchase_price', header: 'Giá mua', align: 'right', render: (r) => formatCurrency(r.purchase_price) },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (r) => (
          <ActionMenu
            items={[
              { kind: 'link', label: 'Xem chi tiết', icon: 'view', href: `/assets/${r.id}` },
              { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/assets/${r.id}/edit` },
              { kind: 'separator' },
              r.status !== 'assigned' && {
                kind: 'delete',
                endpoint: `/api/assets/${r.id}`,
                confirmTitle: 'Xóa tài sản',
                confirmMessage: `Tài sản “${r.asset_code} · ${r.name}” sẽ bị xóa vĩnh viễn cùng lịch sử cấp phát. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        ),
      },
    );
  } else {
    columns.push({ key: 'warranty_until', header: 'Bảo hành đến', render: (r) => formatDate(r.warranty_until) });
  }

  return (
    <>
      <PageHeader
        title={mine && !canManage ? 'Tài sản của tôi' : 'Tài sản'}
        description={mine ? 'Tài sản công ty đang cấp phát cho bạn' : 'Quản lý tài sản, thiết bị và lịch sử cấp phát'}
        actions={
          canManage && (
            <>
              <ExportButtons endpoint="/api/exports/assets" params={sp} />
              <SegmentedNav
                label="Phạm vi"
                items={[
                  { href: '/assets', label: 'Tất cả tài sản', active: !mine },
                  { href: '/assets?mine=1', label: 'Tài sản của tôi', active: mine },
                ]}
              />
              <LinkButton href="/assets/new">+ Thêm tài sản</LinkButton>
            </>
          )
        }
      />
      {counts && !mine && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Sẵn sàng" value={counts.available} tone="green" href="/assets?status=available" />
          <StatCard label="Đang cấp phát" value={counts.assigned} tone="brand" href="/assets?status=assigned" />
          <StatCard label="Đang bảo trì" value={counts.maintenance} tone="yellow" href="/assets?status=maintenance" />
          <StatCard label="Hỏng" value={counts.broken} tone="red" href="/assets?status=broken" />
          <StatCard label="Thanh lý" value={counts.retired} tone="purple" href="/assets?status=retired" />
        </div>
      )}
      <Card flush>
        {!mine && (
          <FilterBar
            basePath="/assets"
            values={sp}
            fields={[
              { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã, tên, serial, người giữ' },
              { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(ASSET_STATUS_LABELS) },
              { name: 'category_id', label: 'Loại', type: 'select', options: categories },
              { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
            ]}
          />
        )}
        <DataTable paginate={false}
          columns={columns}
          rows={result.items}
          rowKey={(r) => r.id}
          emptyText={mine ? 'Bạn chưa được cấp phát tài sản nào' : 'Không có tài sản'}
        />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/assets" searchParams={sp} />
      </Card>
    </>
  );
}
