import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { leaveTypeOptions } from '@/services/leave-type.service';
import { employeeOptions } from '@/services/lookup.service';
import { leaveBalanceCreateSections } from '../../form-config';

export const metadata = { title: 'Thêm quỹ phép' };

export default async function NewLeaveBalancePage() {
  await requirePageAccess('leave', 'manage');
  const [employees, leaveTypes] = await Promise.all([employeeOptions(), leaveTypeOptions()]);
  return (
    <>
      <PageHeader title="Thêm / ghi đè quỹ phép" breadcrumbs={[{ label: 'Quỹ phép', href: '/leave/balances' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={leaveBalanceCreateSections({ employees, leaveTypes })}
          initialValues={{ year: new Date().getFullYear(), carried_over_days: 0, adjustment_days: 0 }}
          endpoint="/api/leave-balances"
          method="POST"
          redirectTo="/leave/balances"
          cancelHref="/leave/balances"
        />
      </Card>
    </>
  );
}
