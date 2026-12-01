import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getEnrollment } from '@/services/training.service';
import { enrollmentFormSections } from '../../form-config';

export const metadata = { title: 'Cập nhật kết quả đào tạo' };

export default async function EditEnrollmentPage({ params }: { params: PageParams }) {
  await requirePageAccess('training', 'manage');
  const { id } = await params;
  const enrollment = await findOr404(getEnrollment(Number(id)));
  const back = `/training/${enrollment.course_id}`;
  return (
    <>
      <PageHeader
        title={`Kết quả: ${enrollment.employee_name}`}
        description={`${enrollment.course_title} (${enrollment.course_code})`}
        breadcrumbs={[{ label: 'Đào tạo', href: '/training' }, { label: enrollment.course_code, href: back }, { label: enrollment.employee_name }]}
      />
      <Card>
        <EntityForm
          sections={enrollmentFormSections()}
          initialValues={enrollment as unknown as Record<string, unknown>}
          endpoint={`/api/training-enrollments/${enrollment.id}`}
          method="PUT"
          redirectTo={back}
          cancelHref={back}
        />
      </Card>
    </>
  );
}
