import { ActionMenu } from '@/components/ui/ActionMenu';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { listAssetCategories } from '@/services/asset.service';
import type { AssetCategoryWithStats } from '@/types';

export const metadata = { title: 'Loại tài sản' };

export default async function AssetCategoriesPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('assets', 'manage');
  const sp = await searchParams;
  const rows = await listAssetCategories(sp.search);

  const columns: Column<AssetCategoryWithStats>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    { key: 'name', header: 'Tên loại', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'depreciation_months', header: 'Khấu hao', render: (r) => (r.depreciation_months ? `${r.depreciation_months} tháng` : '—') },
    { key: 'asset_count', header: 'Số tài sản', align: 'right' },
    { key: 'description', header: 'Mô tả' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Xem tài sản', icon: 'view', href: `/assets?category_id=${r.id}` },
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/assets/categories/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/asset-categories/${r.id}`,
              confirmTitle: 'Xóa loại tài sản',
              confirmMessage: `Loại tài sản “${r.name}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Loại tài sản"
        description="Phân loại tài sản và cấu hình thời gian khấu hao"
        actions={<LinkButton href="/assets/categories/new">+ Thêm loại</LinkButton>}
      />
      <Card flush>
        <FilterBar basePath="/assets/categories" values={sp} fields={[{ name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tên loại' }]} />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </Card>
    </>
  );
}
