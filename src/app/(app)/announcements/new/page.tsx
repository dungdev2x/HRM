import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { departmentOptions } from '@/services/lookup.service';
import { announcementFormSections } from '../form-config';

export const metadata = { title: 'Tạo thông báo' };

export default async function NewAnnouncementPage() {
  await requirePageAccess('announcements', 'manage');
  const departments = await departmentOptions();
  return (
    <>
      <PageHeader title="Tạo thông báo" breadcrumbs={[{ label: 'Thông báo nội bộ', href: '/announcements' }, { label: 'Tạo mới' }]} />
      <Card>
        <EntityForm
          sections={announcementFormSections(departments)}
          initialValues={{ category: 'general', priority: 'normal', is_pinned: false }}
          endpoint="/api/announcements"
          method="POST"
          redirectTo="/announcements/:id"
          cancelHref="/announcements"
        />
      </Card>
    </>
  );
}
