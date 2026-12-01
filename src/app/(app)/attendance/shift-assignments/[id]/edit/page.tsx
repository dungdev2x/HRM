import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { getShiftAssignment, shiftOptions } from '@/services/shift.service';
import { shiftAssignmentFormSections } from '../../../form-config';

export const metadata = { title: 'Sửa phân ca' };

export default async function EditShiftAssignmentPage({ params }: { params: PageParams }) {
  await requirePageAccess('shifts', 'manage');
  const { id } = await params;
  const assignment = await findOr404(getShiftAssignment(Number(id)));
  const [employees, shifts] = await Promise.all([employeeOptions({ includeInactive: true }), shiftOptions()]);
  return (
    <>
      <PageHeader
        title={`Sửa phân ca: ${assignment.employee_name}`}
        breadcrumbs={[{ label: 'Phân ca', href: '/attendance/shift-assignments' }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={shiftAssignmentFormSections({ employees, shifts })}
          initialValues={assignment as unknown as Record<string, unknown>}
          endpoint={`/api/shift-assignments/${assignment.id}`}
          method="PUT"
          redirectTo="/attendance/shift-assignments"
          cancelHref="/attendance/shift-assignments"
        />
      </Card>
    </>
  );
}
