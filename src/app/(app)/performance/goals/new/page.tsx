import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { reviewCycleOptions } from '@/services/performance.service';
import { goalFormSections } from '../../form-config';
import { assignableEmployeeOptions } from '../goal-options';

export const metadata = { title: 'Giao mục tiêu' };

export default async function NewGoalPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('performance');
  const sp = await searchParams;
  const [cycles, employees] = await Promise.all([reviewCycleOptions(), assignableEmployeeOptions(user)]);
  if (employees.length === 0) redirect('/forbidden');
  return (
    <>
      <PageHeader
        title="Giao mục tiêu KPI"
        breadcrumbs={[{ label: 'Mục tiêu KPI', href: '/performance/goals' }, { label: 'Giao mục tiêu' }]}
      />
      <Card>
        <EntityForm
          sections={goalFormSections(cycles, employees)}
          initialValues={{
            review_cycle_id: spNumber(sp.cycle_id) ?? cycles[0]?.value ?? null,
            employee_id: spNumber(sp.employee_id) ?? null,
            weight: 0,
            progress: 0,
            status: 'not_started',
          }}
          endpoint="/api/performance-goals"
          method="POST"
          redirectTo="/performance/goals"
          cancelHref="/performance/goals"
        />
      </Card>
    </>
  );
}
