import Link from 'next/link';
import { DeleteButton } from '@/components/ui/ActionButton';
import { BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { SegmentedNav } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { getDepartmentTree, listDepartments } from '@/services/department.service';
import type { DepartmentWithStats } from '@/types';
import { DepartmentTree } from './DepartmentTree';

export const metadata = { title: 'Phòng ban' };

type SearchParams = Promise<Record<string, string | undefined>>;

export default async function DepartmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageAccess('departments');
  const sp = await searchParams;
  const isTree = sp.view === 'tree';
  const canManage = can(user.role, 'departments', 'manage');
  const statusFilter = {
    name: 'is_active',
    label: 'Trạng thái',
    type: 'select' as const,
    options: [
      { value: '1', label: 'Hoạt động' },
      { value: '0', label: 'Ngừng hoạt động' },
    ],
  };
  const header = (
    <PageHeader
      title="Phòng ban"
      description="Quản lý cơ cấu tổ chức của công ty"
      actions={
        <>
          <SegmentedNav
            label="Kiểu hiển thị"
            items={[
              { href: '/departments', label: 'Dạng bảng', active: !isTree },
              { href: '/departments?view=tree', label: 'Dạng cây', active: isTree },
            ]}
          />
          {canManage && <LinkButton href="/departments/new">+ Thêm phòng ban</LinkButton>}
        </>
      }
    />
  );

  if (isTree) {
    const roots = await getDepartmentTree({ is_active: sp.is_active });
    return (
      <>
        {header}
        <Card flush>
          <FilterBar basePath="/departments" hidden={{ view: 'tree' }} values={sp} fields={[statusFilter]} />
          <DepartmentTree roots={roots} />
        </Card>
      </>
    );
  }

  const rows = await listDepartments({ search: sp.search, is_active: sp.is_active });

  const columns: Column<DepartmentWithStats>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'name',
      header: 'Tên phòng ban',
      render: (r) => (
        <Link href={`/departments/${r.id}`} className="font-medium text-brand-700 hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: 'parent_name', header: 'Trực thuộc' },
    { key: 'manager_name', header: 'Trưởng phòng' },
    { key: 'employee_count', header: 'Nhân sự', align: 'right' },
    { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Hoạt động" no="Ngừng" /> },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <LinkButton href={`/departments/${r.id}/edit`} variant="secondary" size="sm">
            Sửa
          </LinkButton>
          <DeleteButton endpoint={`/api/departments/${r.id}`} />
        </div>
      ),
    });
  }

  return (
    <>
      {header}
      <Card flush>
        <FilterBar
          basePath="/departments"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tên phòng ban' },
            statusFilter,
          ]}
        />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </Card>
    </>
  );
}
