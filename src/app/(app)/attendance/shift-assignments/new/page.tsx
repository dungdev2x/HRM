import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { employeeOptions } from '@/services/lookup.service';
import { shiftOptions } from '@/services/shift.service';
import { shiftAssignmentFormSections } from '../../form-config';

export const metadata = { title: 'Phân ca' };

export default async function NewShiftAssignmentPage() {
  await requirePageAccess('shifts', 'manage');
  const [employees, shifts] = await Promise.all([employeeOptions(), shiftOptions()]);
  return (
    <>
      <PageHeader title="Phân ca cho nhân viên" breadcrumbs={[{ label: 'Phân ca', href: '/attendance/shift-assignments' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={shiftAssignmentFormSections({ employees, shifts })}
          initialValues={{ effective_from: todayString(), weekdays: '1,2,3,4,5' }}
          endpoint="/api/shift-assignments"
          method="POST"
          redirectTo="/attendance/shift-assignments"
          cancelHref="/attendance/shift-assignments"
        />
      </Card>
    </>
  );
}
