import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getShift } from '@/services/shift.service';
import { shiftFormSections } from '../../../form-config';

export const metadata = { title: 'Sửa ca làm việc' };

export default async function EditShiftPage({ params }: { params: PageParams }) {
  await requirePageAccess('shifts', 'manage');
  const { id } = await params;
  const shift = await findOr404(getShift(Number(id)));
  return (
    <>
      <PageHeader title={`Sửa ca: ${shift.name}`} breadcrumbs={[{ label: 'Ca làm việc', href: '/attendance/shifts' }, { label: 'Sửa' }]} />
      <Card>
        <EntityForm
          sections={shiftFormSections()}
          initialValues={shift as unknown as Record<string, unknown>}
          endpoint={`/api/shifts/${shift.id}`}
          method="PUT"
          redirectTo="/attendance/shifts"
          cancelHref="/attendance/shifts"
        />
      </Card>
    </>
  );
}
