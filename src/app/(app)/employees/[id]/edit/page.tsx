import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getEmployee } from '@/services/employee.service';
import { departmentOptions, employeeOptions, positionOptions } from '@/services/lookup.service';
import { employeeFormSections } from '../../form-config';

export const metadata = { title: 'Sửa hồ sơ nhân viên' };

export default async function EditEmployeePage({ params }: { params: PageParams }) {
  await requirePageAccess('employees', 'manage');
  const { id } = await params;
  const employee = await findOr404(getEmployee(Number(id)));
  const [departments, positions, managers] = await Promise.all([departmentOptions(false), positionOptions(false), employeeOptions()]);
  return (
    <>
      <PageHeader
        title={`Sửa hồ sơ: ${employee.full_name}`}
        breadcrumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: employee.full_name, href: `/employees/${id}` }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={employeeFormSections({ departments, positions, managers: managers.filter((m) => m.value !== employee.id) })}
          initialValues={employee as unknown as Record<string, unknown>}
          endpoint={`/api/employees/${id}`}
          method="PUT"
          redirectTo={`/employees/${id}`}
          cancelHref={`/employees/${id}`}
        />
      </Card>
    </>
  );
}
