import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { getAttendanceRecord } from '@/services/attendance.service';
import { employeeOptions } from '@/services/lookup.service';
import { shiftOptions } from '@/services/shift.service';
import { attendanceFormSections } from '../../form-config';

export const metadata = { title: 'Sửa chấm công' };

export default async function EditAttendancePage({ params }: { params: PageParams }) {
  await requirePageAccess('attendance', 'manage');
  const { id } = await params;
  const record = await findOr404(getAttendanceRecord(Number(id)));
  const [employees, shifts] = await Promise.all([employeeOptions({ includeInactive: true }), shiftOptions()]);
  return (
    <>
      <PageHeader
        title={`Sửa chấm công: ${record.employee_name} - ${formatDate(record.work_date)}`}
        breadcrumbs={[{ label: 'Chấm công', href: '/attendance' }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={attendanceFormSections({ employees, shifts })}
          initialValues={
            {
              ...record,
              // Chi giu trang thai da ep thu cong; cac trang thai khac se duoc tinh lai tu gio vao/ra
              status: ['business_trip', 'on_leave', 'holiday'].includes(record.status) ? record.status : null,
            } as unknown as Record<string, unknown>
          }
          endpoint={`/api/attendance/${record.id}`}
          method="PUT"
          redirectTo="/attendance"
          cancelHref="/attendance"
        />
      </Card>
    </>
  );
}
