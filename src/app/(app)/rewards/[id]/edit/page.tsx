import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { getReward } from '@/services/reward.service';
import { rewardFormSections } from '../../../payroll/form-config';

export const metadata = { title: 'Sửa quyết định' };

export default async function EditRewardPage({ params }: { params: PageParams }) {
  await requirePageAccess('rewards', 'manage');
  const { id } = await params;
  const reward = await findOr404(getReward(Number(id)));
  if (reward.payroll_period_id) redirect('/rewards');
  const employees = await employeeOptions({ includeInactive: true });
  return (
    <>
      <PageHeader title={`Sửa quyết định: ${reward.title}`} breadcrumbs={[{ label: 'Khen thưởng - Kỷ luật', href: '/rewards' }, { label: 'Sửa' }]} />
      <Card>
        <EntityForm
          sections={rewardFormSections(employees)}
          initialValues={reward as unknown as Record<string, unknown>}
          endpoint={`/api/rewards/${reward.id}`}
          method="PUT"
          redirectTo="/rewards"
          cancelHref="/rewards"
        />
      </Card>
    </>
  );
}
