import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { departmentOptions, employeeOptions, positionOptions } from '@/services/lookup.service';
import { employeeFormSections } from '../form-config';

export const metadata = { title: 'Thêm nhân viên' };

export default async function NewEmployeePage() {
  await requirePageAccess('employees', 'manage');
  const [departments, positions, managers] = await Promise.all([departmentOptions(), positionOptions(), employeeOptions()]);
  return (
    <>
      <PageHeader title="Thêm nhân viên" breadcrumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={employeeFormSections({ departments, positions, managers })}
          initialValues={{ gender: 'male', marital_status: 'single', employment_type: 'full_time', status: 'probation', hire_date: todayString(), base_salary: 0, pit_method: 'progressive', is_union_member: false }}
          endpoint="/api/employees"
          method="POST"
          redirectTo="/employees/:id"
          cancelHref="/employees"
        />
      </Card>
    </>
  );
}
