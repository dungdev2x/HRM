import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { departmentOptions } from '@/services/lookup.service';
import { getPosition } from '@/services/position.service';
import { positionFormSections } from '../../form-config';

export const metadata = { title: 'Sửa chức vụ' };

export default async function EditPositionPage({ params }: { params: PageParams }) {
  await requirePageAccess('positions', 'manage');
  const { id } = await params;
  const position = await findOr404(getPosition(Number(id)));
  const departments = await departmentOptions(false);
  return (
    <>
      <PageHeader
        title={`Sửa chức vụ: ${position.name}`}
        breadcrumbs={[{ label: 'Chức vụ', href: '/positions' }, { label: position.name }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={positionFormSections(departments)}
          initialValues={position as unknown as Record<string, unknown>}
          endpoint={`/api/positions/${id}`}
          method="PUT"
          redirectTo="/positions"
          cancelHref="/positions"
        />
      </Card>
    </>
  );
}
