import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { allowanceTypeOptions } from '@/services/allowance.service';
import { employeeOptions } from '@/services/lookup.service';
import { employeeAllowanceFormSections } from '../../../form-config';

export const metadata = { title: 'Gán phụ cấp' };

export default async function NewEmployeeAllowancePage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('allowances', 'manage');
  const sp = await searchParams;
  const [employees, types] = await Promise.all([employeeOptions(), allowanceTypeOptions()]);
  return (
    <>
      <PageHeader
        title="Gán phụ cấp cho nhân viên"
        breadcrumbs={[{ label: 'Phụ cấp', href: '/payroll/allowances/employees' }, { label: 'Thêm mới' }]}
      />
      <Card>
        <EntityForm
          sections={employeeAllowanceFormSections(employees, types)}
          initialValues={{ employee_id: spNumber(sp.employee_id) ?? null, effective_from: todayString() }}
          endpoint="/api/employee-allowances"
          method="POST"
          redirectTo="/payroll/allowances/employees"
          cancelHref="/payroll/allowances/employees"
        />
      </Card>
    </>
  );
}
