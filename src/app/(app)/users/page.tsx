import { ExportButtons } from '@/components/ui/ExportButtons';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { listUsers } from '@/services/user.service';
import { roleOptions } from '@/services/role.service';
import { roleLabel } from '@/types';

export const metadata = { title: 'Người dùng' };

export default async function UsersPage({ searchParams }: { searchParams: PageSearchParams }) {
  const me = await requirePageAccess('users');
  const sp = await searchParams;
  const roles = await roleOptions();
  const result = await listUsers({ search: sp.search, role: sp.role, is_active: sp.is_active }, spNumber(sp.page, 1)!, parsePageSize(sp.per_page));

  return (
    <>
      <PageHeader
        title="Người dùng hệ thống"
        description="Quản lý tài khoản đăng nhập và phân quyền"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/users" params={sp} />
            <LinkButton href="/users/new">+ Thêm người dùng</LinkButton>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/users"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Email, họ tên, mã NV' },
            { name: 'role', label: 'Vai trò', type: 'select', options: roles },
            {
              name: 'is_active',
              label: 'Trạng thái',
              type: 'select',
              options: [
                { value: '1', label: 'Hoạt động' },
                { value: '0', label: 'Đã khóa' },
              ],
            },
          ]}
        />
        <DataTable paginate={false}
          rows={result.items}
          rowKey={(r) => r.id}
          columns={[
            { key: 'email', header: 'Email' },
            { key: 'full_name', header: 'Họ tên' },
            { key: 'role', header: 'Vai trò', render: (r) => <Badge tone={r.role === 'admin' ? 'red' : 'blue'}>{roleLabel(r.role, r.role_name)}</Badge> },
            { key: 'employee_code', header: 'Mã NV' },
            { key: 'last_login_at', header: 'Đăng nhập gần nhất', render: (r) => formatDateTime(r.last_login_at) },
            { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Hoạt động" no="Đã khóa" /> },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (r) => (
                <ActionMenu
                  items={[
                    { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/users/${r.id}/edit` },
                    r.id !== me.id && { kind: 'separator' },
                    r.id !== me.id && {
                      kind: 'delete',
                      endpoint: `/api/users/${r.id}`,
                      confirmTitle: 'Xóa tài khoản người dùng',
                      confirmMessage: `Tài khoản “${r.email}” sẽ bị xóa và không thể đăng nhập vào hệ thống. Thao tác này không thể hoàn tác.`,
                    },
                  ]}
                />
              ),
            },
          ]}
        />
        <Pagination basePath="/users" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
