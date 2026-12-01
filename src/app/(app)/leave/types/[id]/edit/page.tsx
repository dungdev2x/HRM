import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getLeaveType } from '@/services/leave-type.service';
import { leaveTypeFormSections } from '../../../form-config';

export const metadata = { title: 'Sửa loại nghỉ phép' };

export default async function EditLeaveTypePage({ params }: { params: PageParams }) {
  await requirePageAccess('leave', 'manage');
  const { id } = await params;
  const type = await findOr404(getLeaveType(Number(id)));
  return (
    <>
      <PageHeader title={`Sửa loại phép: ${type.name}`} breadcrumbs={[{ label: 'Loại nghỉ phép', href: '/leave/types' }, { label: 'Sửa' }]} />
      <Card>
        <EntityForm
          sections={leaveTypeFormSections()}
          initialValues={type as unknown as Record<string, unknown>}
          endpoint={`/api/leave-types/${type.id}`}
          method="PUT"
          redirectTo="/leave/types"
          cancelHref="/leave/types"
        />
      </Card>
    </>
  );
}
