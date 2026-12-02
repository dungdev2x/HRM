import { ActionMenu } from '@/components/ui/ActionMenu';
import { BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, label } from '@/lib/format';
import { can } from '@/lib/permissions';
import { listAllowanceTypes } from '@/services/allowance.service';
import { ALLOWANCE_CALCULATION_TYPE_LABELS, type AllowanceType } from '@/types/payroll';

export const metadata = { title: 'Phụ cấp' };

export default async function AllowancesPage() {
  const user = await requirePageAccess('allowances');
  const canManage = can(user.role, 'allowances', 'manage');

  return (
    <>
      <PageHeader
        title="Phụ cấp"
        description="Danh mục phụ cấp và phụ cấp áp dụng cho từng nhân viên"
        actions={canManage && <LinkButton href="/payroll/allowances/types/new">+ Thêm loại phụ cấp</LinkButton>}
      />
      <TypesTab canManage={canManage} />
    </>
  );
}

async function TypesTab({ canManage }: { canManage: boolean }) {
  const rows = await listAllowanceTypes();
  const columns: Column<AllowanceType>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    { key: 'name', header: 'Tên phụ cấp', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'calculation_type', header: 'Cách tính', render: (r) => label(ALLOWANCE_CALCULATION_TYPE_LABELS, r.calculation_type) },
    { key: 'default_amount', header: 'Mức mặc định', align: 'right', render: (r) => formatCurrency(r.default_amount) },
    { key: 'is_taxable', header: 'Chịu thuế', render: (r) => <BooleanBadge value={r.is_taxable} /> },
    {
      key: 'tax_exempt_limit',
      header: 'Mức miễn thuế',
      align: 'right',
      render: (r) => (r.tax_exempt_limit > 0 ? formatCurrency(r.tax_exempt_limit) : '—'),
    },
    { key: 'is_insurable', header: 'Đóng BH', render: (r) => <BooleanBadge value={r.is_insurable} /> },
    { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Đang dùng" no="Ngừng" /> },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/payroll/allowances/types/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/allowance-types/${r.id}`,
              confirmTitle: 'Xóa loại phụ cấp',
              confirmMessage: `Loại phụ cấp “${r.name}” sẽ bị xóa vĩnh viễn khỏi danh mục. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }
  return (
    <Card flush>
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} emptyText="Chưa có loại phụ cấp" />
    </Card>
  );
}
