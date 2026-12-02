import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatTime } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listShifts } from '@/services/shift.service';
import type { WorkShift } from '@/types';

export const metadata = { title: 'Ca làm việc' };

export default async function ShiftsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('shifts');
  const sp = await searchParams;
  const rows = await listShifts({ search: sp.search, is_active: sp.is_active });
  const canManage = can(user.role, 'shifts', 'manage');

  const columns: Column<WorkShift>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'name',
      header: 'Tên ca',
      render: (r) => (
        <span className="flex items-center gap-2">
          <span className="font-medium">{r.name}</span>
          {r.is_default && <Badge tone="blue">Mặc định</Badge>}
          {r.is_night_shift && <Badge tone="purple">Ca đêm</Badge>}
        </span>
      ),
    },
    { key: 'time', header: 'Thời gian', render: (r) => `${formatTime(r.start_time)} – ${formatTime(r.end_time)}` },
    { key: 'break', header: 'Nghỉ giữa ca', render: (r) => (r.break_start ? `${formatTime(r.break_start)} – ${formatTime(r.break_end)}` : '—') },
    { key: 'work_hours', header: 'Giờ công', align: 'right' },
    { key: 'grace', header: 'Cho phép muộn/sớm', render: (r) => `${r.late_grace_minutes}p / ${r.early_grace_minutes}p` },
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
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/attendance/shifts/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/shifts/${r.id}`,
              confirmTitle: 'Xóa ca làm việc',
              confirmMessage: `Ca làm việc “${r.name}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Ca làm việc"
        description="Định nghĩa khung giờ làm việc dùng để tính đi muộn, về sớm và ngày công"
        actions={canManage && <LinkButton href="/attendance/shifts/new">+ Thêm ca</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/attendance/shifts"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tên ca' },
            { name: 'is_active', label: 'Trạng thái', type: 'select', options: [{ value: '1', label: 'Đang dùng' }, { value: '0', label: 'Ngừng' }] },
          ]}
        />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </Card>
    </>
  );
}
