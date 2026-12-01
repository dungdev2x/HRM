import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { departmentOptions } from '@/services/lookup.service';
import { positionFormSections } from '../form-config';

export const metadata = { title: 'Thêm chức vụ' };

export default async function NewPositionPage() {
  await requirePageAccess('positions', 'manage');
  const departments = await departmentOptions();
  return (
    <>
      <PageHeader title="Thêm chức vụ" breadcrumbs={[{ label: 'Chức vụ', href: '/positions' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={positionFormSections(departments)}
          initialValues={{ level: 1, is_active: true }}
          endpoint="/api/positions"
          method="POST"
          redirectTo="/positions"
          cancelHref="/positions"
        />
      </Card>
    </>
  );
}
