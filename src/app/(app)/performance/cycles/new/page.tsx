import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { reviewCycleFormSections } from '../../form-config';

export const metadata = { title: 'Tạo kỳ đánh giá' };

export default async function NewReviewCyclePage() {
  await requirePageAccess('performance', 'manage');
  return (
    <>
      <PageHeader title="Tạo kỳ đánh giá" breadcrumbs={[{ label: 'Đánh giá hiệu suất', href: '/performance' }, { label: 'Tạo kỳ' }]} />
      <Card>
        <EntityForm
          sections={reviewCycleFormSections()}
          initialValues={{ cycle_type: 'quarterly', status: 'planned' }}
          endpoint="/api/review-cycles"
          method="POST"
          redirectTo="/performance/cycles/:id"
          cancelHref="/performance"
        />
      </Card>
    </>
  );
}
