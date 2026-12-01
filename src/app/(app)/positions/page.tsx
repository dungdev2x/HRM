import { DeleteButton } from '@/components/ui/ActionButton';
import { BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { departmentOptions } from '@/services/lookup.service';
import { listPositions } from '@/services/position.service';
import { POSITION_LEVEL_LABELS, type PositionWithDepartment } from '@/types';

export const metadata = { title: 'Chức vụ' };

export default async function PositionsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('positions');
  const sp = await searchParams;
  const [rows, departments] = await Promise.all([
    listPositions({ search: sp.search, department_id: sp.department_id }),
    departmentOptions(false),
  ]);
  const canManage = can(user.role, 'positions', 'manage');

  const columns: Column<PositionWithDepartment>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    { key: 'name', header: 'Tên chức vụ', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'department_name', header: 'Phòng ban' },
    { key: 'level', header: 'Cấp bậc', render: (r) => `${r.level} - ${POSITION_LEVEL_LABELS[r.level] ?? ''}` },
    {
      key: 'salary',
      header: 'Khung lương',
      render: (r) => (r.min_salary || r.max_salary ? `${formatCurrency(r.min_salary)} - ${formatCurrency(r.max_salary)}` : '—'),
    },
    { key: 'employee_count', header: 'Nhân sự', align: 'right' },
    { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Sử dụng" no="Ngừng" /> },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <LinkButton href={`/positions/${r.id}/edit`} variant="secondary" size="sm">
            Sửa
          </LinkButton>
          <DeleteButton endpoint={`/api/positions/${r.id}`} />
        </div>
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Chức vụ"
        description="Danh mục chức vụ, cấp bậc và khung lương"
        actions={canManage && <LinkButton href="/positions/new">+ Thêm chức vụ</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/positions"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tên chức vụ' },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
          ]}
        />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </Card>
    </>
  );
}
