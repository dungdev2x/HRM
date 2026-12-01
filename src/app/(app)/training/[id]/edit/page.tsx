import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getCourse } from '@/services/training.service';
import { courseFormSections } from '../../form-config';

export const metadata = { title: 'Sửa khóa đào tạo' };

export default async function EditCoursePage({ params }: { params: PageParams }) {
  await requirePageAccess('training', 'manage');
  const { id } = await params;
  const course = await findOr404(getCourse(Number(id)));
  return (
    <>
      <PageHeader
        title={`Sửa: ${course.title}`}
        breadcrumbs={[{ label: 'Đào tạo', href: '/training' }, { label: course.code, href: `/training/${course.id}` }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={courseFormSections()}
          initialValues={course as unknown as Record<string, unknown>}
          endpoint={`/api/training-courses/${course.id}`}
          method="PUT"
          redirectTo={`/training/${course.id}`}
          cancelHref={`/training/${course.id}`}
        />
      </Card>
    </>
  );
}
