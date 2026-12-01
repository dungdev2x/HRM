import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { employeeOptions } from '@/services/lookup.service';
import { shiftOptions } from '@/services/shift.service';
import { attendanceFormSections } from '../form-config';

export const metadata = { title: 'Nhập chấm công' };

export default async function NewAttendancePage() {
  await requirePageAccess('attendance', 'manage');
  const [employees, shifts] = await Promise.all([employeeOptions(), shiftOptions()]);
  return (
    <>
      <PageHeader title="Nhập chấm công thủ công" breadcrumbs={[{ label: 'Chấm công', href: '/attendance' }, { label: 'Nhập thủ công' }]} />
      <Card>
        <EntityForm
          sections={attendanceFormSections({ employees, shifts })}
          initialValues={{ work_date: todayString(), check_in_method: 'manual' }}
          endpoint="/api/attendance"
          method="POST"
          redirectTo="/attendance"
          cancelHref="/attendance"
        />
      </Card>
    </>
  );
}
