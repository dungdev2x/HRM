import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, BooleanBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { can, SUPER_ADMIN_ROLE } from '@/lib/permissions';
import { getRole, listRoleUsers } from '@/services/role.service';
import { PermissionMatrix } from '../PermissionMatrix';

export const metadata = { title: 'Chi tiết vai trò' };

export default async function RoleDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('roles');
  const { id } = await params;
  const role = await findOr404(getRole(Number(id)));
  const users = await listRoleUsers(role.code);
  const canManage = can(user.role, 'roles', 'manage');
  const canSeeUsers = can(user.role, 'users', 'manage');
  const isSuperAdmin = role.code === SUPER_ADMIN_ROLE;

  return (
    <>
      <PageHeader
        title={role.name}
        description={role.description ?? undefined}
        breadcrumbs={[{ label: 'Phân quyền', href: '/roles' }, { label: role.name }]}
        actions={
          <>
            <span className="font-mono text-xs text-slate-400">{role.code}</span>
            {role.is_system ? <Badge tone="purple">Vai trò hệ thống</Badge> : <Badge tone="blue">Vai trò tùy chỉnh</Badge>}
            {canManage && (
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  {
                    kind: 'modal',
                    label: 'Chỉnh sửa thông tin',
                    icon: 'edit',
                    form: {
                      title: 'Sửa thông tin vai trò',
                      description: `Mã: ${role.code} (không đổi được)`,
                      size: 'md',
                      initialValues: { name: role.name, description: role.description },
                      endpoint: `/api/roles/${role.id}`,
                      method: 'PUT',
                      submitLabel: 'Lưu',
                      sections: [
                        {
                          fields: [
                            { name: 'name', label: 'Tên vai trò', type: 'text', required: true, colSpan: 2 },
                            { name: 'description', label: 'Mô tả', type: 'textarea', rows: 3 },
                          ],
                        },
                      ],
                    },
                  },
                  !role.is_system && users.length === 0 && { kind: 'separator' },
                  !role.is_system &&
                    users.length === 0 && {
                      kind: 'delete',
                      endpoint: `/api/roles/${role.id}`,
                      redirectTo: '/roles',
                      confirmTitle: 'Xóa vai trò',
                      confirmMessage: `Vai trò “${role.name}” cùng toàn bộ cấu hình phân quyền sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                    },
                ]}
              />
            )}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-4">
        <Card flush title="Quyền theo chức năng" className="xl:col-span-3">
          <PermissionMatrix
            roleId={role.id}
            initial={role.permissions}
            readOnly={!canManage}
            isSystem={role.is_system}
            isSuperAdmin={isSuperAdmin}
          />
        </Card>
        <div className="space-y-6">
          <Card title={`Người dùng (${users.length})`}>
            {users.length === 0 ? (
              <p className="text-sm text-slate-400">Chưa có người dùng nào</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {users.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-2">
                    <span>
                      {canSeeUsers ? (
                        <Link href={`/users/${u.id}/edit`} className="text-slate-700 hover:text-brand-700">
                          {u.full_name}
                        </Link>
                      ) : (
                        u.full_name
                      )}
                      <span className="block text-xs text-slate-400">{u.email}</span>
                    </span>
                    {!u.is_active && <BooleanBadge value={false} no="Đã khóa" />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
