import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getAllowanceType } from '@/services/allowance.service';
import { allowanceTypeFormSections } from '../../../../form-config';

export const metadata = { title: 'Sửa loại phụ cấp' };

export default async function EditAllowanceTypePage({ params }: { params: PageParams }) {
  await requirePageAccess('allowances', 'manage');
  const { id } = await params;
  const type = await findOr404(getAllowanceType(Number(id)));
  return (
    <>
      <PageHeader
        title={`Sửa loại phụ cấp: ${type.name}`}
        breadcrumbs={[{ label: 'Phụ cấp', href: '/payroll/allowances' }, { label: type.name }]}
      />
      <Card>
        <EntityForm
          sections={allowanceTypeFormSections()}
          initialValues={type as unknown as Record<string, unknown>}
          endpoint={`/api/allowance-types/${type.id}`}
          method="PUT"
          redirectTo="/payroll/allowances"
          cancelHref="/payroll/allowances"
        />
      </Card>
    </>
  );
}
