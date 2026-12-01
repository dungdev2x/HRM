import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { rewardFormSections } from '../../payroll/form-config';

export const metadata = { title: 'Thêm quyết định khen thưởng / kỷ luật' };

export default async function NewRewardPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('rewards', 'manage');
  const sp = await searchParams;
  const employees = await employeeOptions();
  return (
    <>
      <PageHeader
        title="Thêm quyết định khen thưởng / kỷ luật"
        breadcrumbs={[{ label: 'Khen thưởng - Kỷ luật', href: '/rewards' }, { label: 'Thêm mới' }]}
      />
      <Card>
        <EntityForm
          sections={rewardFormSections(employees)}
          initialValues={{
            employee_id: spNumber(sp.employee_id) ?? null,
            record_type: sp.type === 'discipline' ? 'discipline' : 'reward',
            decision_date: todayString(),
            amount: 0,
            include_in_payroll: true,
          }}
          endpoint="/api/rewards"
          method="POST"
          redirectTo="/rewards"
          cancelHref="/rewards"
        />
      </Card>
    </>
  );
}
