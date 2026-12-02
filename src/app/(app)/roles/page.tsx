import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { ACTION_DESCRIPTIONS, ACTION_LABELS, ACTIONS, can, MODULE_DEFINITIONS, MODULES, SUPER_ADMIN_ROLE } from '@/lib/permissions';
import { listRoles } from '@/services/role.service';

export const metadata = { title: 'Phân quyền' };

const TOTAL_PERMISSIONS = MODULES.reduce((s, m) => s + MODULE_DEFINITIONS[m].actions.length, 0);

export default async function RolesPage() {
  const user = await requirePageAccess('roles');
  const canManage = can(user.role, 'roles', 'manage');
  const roles = await listRoles();

  return (
    <>
      <PageHeader
        title="Phân quyền"
        description="Quản lý vai trò và quyền truy cập từng chức năng của hệ thống"
        actions={canManage && <LinkButton href="/roles/new">+ Thêm vai trò</LinkButton>}
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card flush className="xl:col-span-2" title={`Vai trò (${roles.length})`}>
          <DataTable
            rows={roles}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'name',
                header: 'Vai trò',
                render: (r) => (
                  <div>
                    <Link href={`/roles/${r.id}`} className="font-medium text-brand-700 hover:underline">
                      {r.name}
                    </Link>
                    <span className="ml-2 font-mono text-xs text-slate-400">{r.code}</span>
                    {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                  </div>
                ),
              },
              {
                key: 'is_system',
                header: 'Loại',
                render: (r) => (r.is_system ? <Badge tone="purple">Hệ thống</Badge> : <Badge tone="blue">Tùy chỉnh</Badge>),
              },
              {
                key: 'permission_count',
                header: 'Số quyền',
                align: 'right',
                render: (r) => (r.code === SUPER_ADMIN_ROLE ? 'Toàn quyền' : `${r.permission_count}/${TOTAL_PERMISSIONS}`),
              },
              { key: 'user_count', header: 'Người dùng', align: 'right' },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (r) => (
                  <ActionMenu
                    items={[
                      canManage && r.code !== SUPER_ADMIN_ROLE
                        ? { kind: 'link', label: 'Phân quyền', icon: 'edit', href: `/roles/${r.id}` }
                        : { kind: 'link', label: 'Xem chi tiết', icon: 'view', href: `/roles/${r.id}` },
                      canManage && !r.is_system && r.user_count === 0 && { kind: 'separator' },
                      canManage &&
                        !r.is_system &&
                        r.user_count === 0 && {
                          kind: 'delete',
                          endpoint: `/api/roles/${r.id}`,
                          confirmTitle: 'Xóa vai trò',
                          confirmMessage: `Vai trò “${r.name}” cùng toàn bộ cấu hình phân quyền sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                        },
                    ]}
                  />
                ),
              },
            ]}
          />
        </Card>
        <Card title="Ý nghĩa các quyền">
          <dl className="space-y-3 text-sm">
            {ACTIONS.map((a) => (
              <div key={a}>
                <dt className="font-medium text-slate-800">{ACTION_LABELS[a]}</dt>
                <dd className="text-slate-500">{ACTION_DESCRIPTIONS[a]}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500">
            Thay đổi phân quyền có hiệu lực ngay, người dùng không cần đăng nhập lại. Vai trò hệ thống không xóa được nhưng có thể
            chỉnh quyền và khôi phục mặc định.
          </p>
        </Card>
      </div>
    </>
  );
}
