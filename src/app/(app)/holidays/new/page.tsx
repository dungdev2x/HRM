import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { holidayFormSections } from '../form-config';

export const metadata = { title: 'Thêm ngày lễ' };

export default async function NewHolidayPage() {
  await requirePageAccess('holidays', 'manage');
  return (
    <>
      <PageHeader title="Thêm ngày lễ" breadcrumbs={[{ label: 'Ngày lễ', href: '/holidays' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={holidayFormSections()}
          initialValues={{ is_paid: true }}
          endpoint="/api/holidays"
          method="POST"
          redirectTo="/holidays"
          cancelHref="/holidays"
        />
      </Card>
    </>
  );
}
