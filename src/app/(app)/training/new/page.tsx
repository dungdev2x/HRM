import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { courseFormSections } from '../form-config';

export const metadata = { title: 'Thêm khóa đào tạo' };

export default async function NewCoursePage() {
  await requirePageAccess('training', 'manage');
  return (
    <>
      <PageHeader title="Thêm khóa đào tạo" breadcrumbs={[{ label: 'Đào tạo', href: '/training' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={courseFormSections()}
          initialValues={{ course_type: 'internal', status: 'planned', cost_per_person: 0, is_mandatory: false }}
          endpoint="/api/training-courses"
          method="POST"
          redirectTo="/training/:id"
          cancelHref="/training"
        />
      </Card>
    </>
  );
}
