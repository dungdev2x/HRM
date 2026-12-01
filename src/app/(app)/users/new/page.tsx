import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { employeeOptions } from '@/services/lookup.service';
import { roleOptions } from '@/services/role.service';
import { userFormSections } from '../form-config';

export const metadata = { title: 'Thêm người dùng' };

export default async function NewUserPage() {
  await requirePageAccess('users', 'manage');
  const [employees, roles] = await Promise.all([employeeOptions(), roleOptions()]);
  return (
    <>
      <PageHeader title="Thêm người dùng" breadcrumbs={[{ label: 'Người dùng', href: '/users' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={userFormSections(employees, roles, false)}
          initialValues={{ role: 'employee', is_active: true }}
          endpoint="/api/users"
          method="POST"
          redirectTo="/users"
          cancelHref="/users"
        />
      </Card>
    </>
  );
}
