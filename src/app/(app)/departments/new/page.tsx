import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { departmentOptions, employeeOptions } from '@/services/lookup.service';
import { departmentFormSections } from '../form-config';

export const metadata = { title: 'Thêm phòng ban' };

export default async function NewDepartmentPage() {
  await requirePageAccess('departments', 'manage');
  const [departments, employees] = await Promise.all([departmentOptions(), employeeOptions()]);
  return (
    <>
      <PageHeader title="Thêm phòng ban" breadcrumbs={[{ label: 'Phòng ban', href: '/departments' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={departmentFormSections({ departments, employees })}
          initialValues={{ is_active: true }}
          endpoint="/api/departments"
          method="POST"
          redirectTo="/departments/:id"
          cancelHref="/departments"
        />
      </Card>
    </>
  );
}
