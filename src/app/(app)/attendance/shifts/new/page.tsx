import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { shiftFormSections } from '../../form-config';

export const metadata = { title: 'Thêm ca làm việc' };

export default async function NewShiftPage() {
  await requirePageAccess('shifts', 'manage');
  return (
    <>
      <PageHeader title="Thêm ca làm việc" breadcrumbs={[{ label: 'Ca làm việc', href: '/attendance/shifts' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={shiftFormSections()}
          initialValues={{
            start_time: '08:00',
            end_time: '17:00',
            break_start: '12:00',
            break_end: '13:00',
            work_hours: 8,
            late_grace_minutes: 5,
            early_grace_minutes: 5,
            is_active: true,
          }}
          endpoint="/api/shifts"
          method="POST"
          redirectTo="/attendance/shifts"
          cancelHref="/attendance/shifts"
        />
      </Card>
    </>
  );
}
