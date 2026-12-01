import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { departmentOptions, positionOptions } from '@/services/lookup.service';
import { jobPostingFormSections } from '../../form-config';

export const metadata = { title: 'Tạo tin tuyển dụng' };

export default async function NewJobPostingPage() {
  await requirePageAccess('recruitment', 'manage');
  const [departments, positions] = await Promise.all([departmentOptions(), positionOptions()]);
  return (
    <>
      <PageHeader title="Tạo tin tuyển dụng" breadcrumbs={[{ label: 'Tuyển dụng', href: '/recruitment' }, { label: 'Tạo mới' }]} />
      <Card>
        <EntityForm
          sections={jobPostingFormSections({ departments, positions })}
          initialValues={{ quantity: 1, employment_type: 'full_time', status: 'draft', open_date: todayString() }}
          endpoint="/api/job-postings"
          method="POST"
          redirectTo="/recruitment/jobs/:id"
          cancelHref="/recruitment"
        />
      </Card>
    </>
  );
}
