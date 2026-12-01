import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getLeaveBalance } from '@/services/leave-balance.service';
import { leaveBalanceUpdateSections } from '../../../form-config';

export const metadata = { title: 'Điều chỉnh quỹ phép' };

export default async function EditLeaveBalancePage({ params }: { params: PageParams }) {
  await requirePageAccess('leave', 'manage');
  const { id } = await params;
  const balance = await findOr404(getLeaveBalance(Number(id)));
  return (
    <>
      <PageHeader title="Điều chỉnh quỹ phép" breadcrumbs={[{ label: 'Quỹ phép', href: '/leave/balances' }, { label: 'Điều chỉnh' }]} />
      <Card className="mb-6">
        <DescriptionList
          columns={3}
          items={[
            { label: 'Nhân viên', value: `${balance.employee_name} (${balance.employee_code})` },
            { label: 'Loại phép', value: balance.leave_type_name },
            { label: 'Năm', value: balance.year },
            { label: 'Đã dùng', value: balance.used_days },
            { label: 'Còn lại', value: balance.remaining_days },
          ]}
        />
      </Card>
      <Card>
        <EntityForm
          sections={leaveBalanceUpdateSections()}
          initialValues={balance as unknown as Record<string, unknown>}
          endpoint={`/api/leave-balances/${balance.id}`}
          method="PUT"
          redirectTo={`/leave/balances?year=${balance.year}`}
          cancelHref="/leave/balances"
        />
      </Card>
    </>
  );
}
