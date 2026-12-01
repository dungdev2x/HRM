import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { listRolesWithPermissions } from '@/services/role.service';
import { RoleCreateForm, type RoleTemplate } from './RoleCreateForm';

export const metadata = { title: 'Thêm vai trò' };

export default async function NewRolePage() {
  await requirePageAccess('roles', 'manage');
  const roles = await listRolesWithPermissions();
  const templates: RoleTemplate[] = roles.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    is_system: r.is_system,
    permissions: r.permissions,
  }));
  return (
    <>
      <PageHeader
        title="Thêm vai trò"
        description="Tạo vai trò mới và chọn các chức năng mà người dùng thuộc vai trò này được phép sử dụng"
        breadcrumbs={[{ label: 'Phân quyền', href: '/roles' }, { label: 'Thêm mới' }]}
      />
      <RoleCreateForm templates={templates} />
    </>
  );
}
