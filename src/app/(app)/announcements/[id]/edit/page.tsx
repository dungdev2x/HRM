import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getAnnouncement } from '@/services/announcement.service';
import { departmentOptions } from '@/services/lookup.service';
import { announcementFormSections } from '../../form-config';

export const metadata = { title: 'Sửa thông báo' };

export default async function EditAnnouncementPage({ params }: { params: PageParams }) {
  await requirePageAccess('announcements', 'manage');
  const { id } = await params;
  const announcement = await findOr404(getAnnouncement(Number(id)));
  const departments = await departmentOptions(false);
  return (
    <>
      <PageHeader
        title="Sửa thông báo"
        breadcrumbs={[
          { label: 'Thông báo nội bộ', href: '/announcements' },
          { label: announcement.title, href: `/announcements/${announcement.id}` },
          { label: 'Sửa' },
        ]}
      />
      <Card>
        <EntityForm
          sections={announcementFormSections(departments)}
          initialValues={announcement as unknown as Record<string, unknown>}
          endpoint={`/api/announcements/${announcement.id}`}
          method="PUT"
          redirectTo={`/announcements/${announcement.id}`}
          cancelHref={`/announcements/${announcement.id}`}
        />
      </Card>
    </>
  );
}
