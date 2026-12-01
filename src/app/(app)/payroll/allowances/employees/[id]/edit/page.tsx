import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { allowanceTypeOptions, getEmployeeAllowance } from '@/services/allowance.service';
import { employeeOptions } from '@/services/lookup.service';
import { employeeAllowanceFormSections } from '../../../../form-config';

export const metadata = { title: 'Sửa phụ cấp nhân viên' };

export default async function EditEmployeeAllowancePage({ params }: { params: PageParams }) {
  await requirePageAccess('allowances', 'manage');
  const { id } = await params;
  const item = await findOr404(getEmployeeAllowance(Number(id)));
  const [employees, types] = await Promise.all([employeeOptions({ includeInactive: true }), allowanceTypeOptions()]);
  return (
    <>
      <PageHeader
        title={`Sửa phụ cấp: ${item.allowance_name} - ${item.employee_name}`}
        breadcrumbs={[{ label: 'Phụ cấp', href: '/payroll/allowances/employees' }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={employeeAllowanceFormSections(employees, types)}
          initialValues={item as unknown as Record<string, unknown>}
          endpoint={`/api/employee-allowances/${item.id}`}
          method="PUT"
          redirectTo="/payroll/allowances/employees"
          cancelHref="/payroll/allowances/employees"
        />
      </Card>
    </>
  );
}
