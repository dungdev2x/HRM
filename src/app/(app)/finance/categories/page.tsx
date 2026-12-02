import { ActionMenu } from '@/components/ui/ActionMenu';
import { BooleanBadge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { listExpenseCategories } from '@/services/finance.service';
import { CATEGORY_TYPE_LABELS, toOptions, type ExpenseCategory } from '@/types';

export const metadata = { title: 'Danh mục thu chi' };

export default async function ExpenseCategoriesPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('finance', 'manage');
  const sp = await searchParams;
  const rows = await listExpenseCategories({ search: sp.search, category_type: sp.category_type });

  const columns: Column<ExpenseCategory>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    { key: 'name', header: 'Tên danh mục', render: (r) => <span className="font-medium">{r.name}</span> },
    {
      key: 'category_type',
      header: 'Loại',
      render: (r) => <StatusBadge value={r.category_type} labels={CATEGORY_TYPE_LABELS} tones={{ income: 'green', expense: 'red' }} />,
    },
    { key: 'description', header: 'Mô tả' },
    { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Đang dùng" no="Ngừng" /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/finance/categories/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/expense-categories/${r.id}`,
              confirmTitle: 'Xóa danh mục thu chi',
              confirmMessage: `Danh mục “${r.name}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Danh mục thu chi"
        description="Phân loại các khoản thu, chi và đề nghị thanh toán"
        actions={<LinkButton href="/finance/categories/new">+ Thêm danh mục</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/finance/categories"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tên danh mục' },
            { name: 'category_type', label: 'Loại', type: 'select', options: toOptions(CATEGORY_TYPE_LABELS) },
          ]}
        />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </Card>
    </>
  );
}
