import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { leaveTypeFormSections } from '../../form-config';

export const metadata = { title: 'Thêm loại nghỉ phép' };

export default async function NewLeaveTypePage() {
  await requirePageAccess('leave', 'manage');
  return (
    <>
      <PageHeader title="Thêm loại nghỉ phép" breadcrumbs={[{ label: 'Loại nghỉ phép', href: '/leave/types' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={leaveTypeFormSections()}
          initialValues={{ days_per_year: 0, max_carry_over_days: 0, is_paid: true, is_active: true }}
          endpoint="/api/leave-types"
          method="POST"
          redirectTo="/leave/types"
          cancelHref="/leave/types"
        />
      </Card>
    </>
  );
}
