import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getReviewCycle } from '@/services/performance.service';
import { reviewCycleFormSections } from '../../../form-config';

export const metadata = { title: 'Sửa kỳ đánh giá' };

export default async function EditReviewCyclePage({ params }: { params: PageParams }) {
  await requirePageAccess('performance', 'manage');
  const { id } = await params;
  const cycle = await findOr404(getReviewCycle(Number(id)));
  return (
    <>
      <PageHeader
        title={`Sửa: ${cycle.name}`}
        breadcrumbs={[
          { label: 'Đánh giá hiệu suất', href: '/performance' },
          { label: cycle.name, href: `/performance/cycles/${cycle.id}` },
          { label: 'Sửa' },
        ]}
      />
      <Card>
        <EntityForm
          sections={reviewCycleFormSections()}
          initialValues={cycle as unknown as Record<string, unknown>}
          endpoint={`/api/review-cycles/${cycle.id}`}
          method="PUT"
          redirectTo={`/performance/cycles/${cycle.id}`}
          cancelHref={`/performance/cycles/${cycle.id}`}
        />
      </Card>
    </>
  );
}
