import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { contractFormSections } from '../form-config';

export const metadata = { title: 'Tạo hợp đồng' };

export default async function NewContractPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('contracts', 'manage');
  const sp = await searchParams;
  const employeeId = spNumber(sp.employee_id);
  const employees = await employeeOptions();
  const emp = employeeId
    ? await queryOne<{ base_salary: number; insurance_salary: number | null }>('SELECT base_salary, insurance_salary FROM employees WHERE id = ?', [employeeId])
    : null;
  return (
    <>
      <PageHeader title="Tạo hợp đồng lao động" breadcrumbs={[{ label: 'Hợp đồng', href: '/contracts' }, { label: 'Tạo mới' }]} />
      <Card>
        <EntityForm
          sections={contractFormSections(employees, employees)}
          initialValues={{
            employee_id: employeeId ?? null,
            contract_type: 'fixed_term',
            status: 'draft',
            start_date: todayString(),
            signed_date: todayString(),
            base_salary: emp?.base_salary ?? 0,
            insurance_salary: emp?.insurance_salary ?? null,
            salary_rate: 100,
            working_hours_per_week: 40,
          }}
          endpoint="/api/contracts"
          method="POST"
          redirectTo="/contracts/:id"
          cancelHref="/contracts"
        />
      </Card>
    </>
  );
}
