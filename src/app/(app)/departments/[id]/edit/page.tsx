import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404 } from '@/lib/page';
import { getDepartment } from '@/services/department.service';
import { departmentOptions, employeeOptions } from '@/services/lookup.service';
import { departmentFormSections } from '../../form-config';

export const metadata = { title: 'Sửa phòng ban' };

export default async function EditDepartmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageAccess('departments', 'manage');
  const { id } = await params;
  const department = await findOr404(getDepartment(Number(id)));
  const [departments, employees] = await Promise.all([departmentOptions(false), employeeOptions()]);
  return (
    <>
      <PageHeader
        title={`Sửa phòng ban: ${department.name}`}
        breadcrumbs={[{ label: 'Phòng ban', href: '/departments' }, { label: department.name, href: `/departments/${id}` }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={departmentFormSections({ departments: departments.filter((d) => d.value !== department.id), employees })}
          initialValues={department as unknown as Record<string, unknown>}
          endpoint={`/api/departments/${id}`}
          method="PUT"
          redirectTo={`/departments/${id}`}
          cancelHref={`/departments/${id}`}
        />
      </Card>
    </>
  );
}
