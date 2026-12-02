import { ActionMenu } from '@/components/ui/ActionMenu';
import { BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { listLeaveTypes } from '@/services/leave-type.service';
import type { LeaveType } from '@/types';

export const metadata = { title: 'Loại nghỉ phép' };

export default async function LeaveTypesPage() {
  await requirePageAccess('leave', 'manage');
  const rows = await listLeaveTypes();

  const columns: Column<LeaveType>[] = [
    {
      key: 'code',
      header: 'Mã',
      render: (r) => (
        <span className="flex items-center gap-2 font-mono text-xs">
          {r.color && <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: r.color }} />}
          {r.code}
        </span>
      ),
    },
    { key: 'name', header: 'Tên', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'days_per_year', header: 'Ngày/năm', align: 'right', render: (r) => (Number(r.days_per_year) > 0 ? r.days_per_year : 'Không giới hạn') },
    { key: 'is_paid', header: 'Hưởng lương', render: (r) => <BooleanBadge value={r.is_paid} /> },
    { key: 'requires_attachment', header: 'Cần giấy tờ', render: (r) => <BooleanBadge value={r.requires_attachment} /> },
    { key: 'carry', header: 'Chuyển phép', render: (r) => (r.allow_carry_over ? `Tối đa ${r.max_carry_over_days} ngày` : 'Không') },
    { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Đang dùng" no="Ngừng" /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/leave/types/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/leave-types/${r.id}`,
              confirmTitle: 'Xóa loại nghỉ phép',
              confirmMessage: `Loại nghỉ phép “${r.name}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Loại nghỉ phép"
        description="Phép năm, nghỉ ốm, thai sản, việc riêng, nghỉ không lương..."
        breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Loại nghỉ phép' }]}
        actions={<LinkButton href="/leave/types/new">+ Thêm loại phép</LinkButton>}
      />
      <Card flush>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </Card>
    </>
  );
}
