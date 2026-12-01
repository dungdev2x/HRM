import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getHoliday } from '@/services/holiday.service';
import { holidayFormSections } from '../../form-config';

export const metadata = { title: 'Sửa ngày lễ' };

export default async function EditHolidayPage({ params }: { params: PageParams }) {
  await requirePageAccess('holidays', 'manage');
  const { id } = await params;
  const holiday = await findOr404(getHoliday(Number(id)));
  return (
    <>
      <PageHeader title={`Sửa ngày lễ: ${holiday.name}`} breadcrumbs={[{ label: 'Ngày lễ', href: '/holidays' }, { label: 'Sửa' }]} />
      <Card>
        <EntityForm
          sections={holidayFormSections()}
          initialValues={holiday as unknown as Record<string, unknown>}
          endpoint={`/api/holidays/${holiday.id}`}
          method="PUT"
          redirectTo="/holidays"
          cancelHref="/holidays"
        />
      </Card>
    </>
  );
}
