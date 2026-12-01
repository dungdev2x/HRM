import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { departmentOptions, positionOptions } from '@/services/lookup.service';
import { getJobPosting } from '@/services/recruitment.service';
import { jobPostingFormSections } from '../../../form-config';

export const metadata = { title: 'Sửa tin tuyển dụng' };

export default async function EditJobPostingPage({ params }: { params: PageParams }) {
  await requirePageAccess('recruitment', 'manage');
  const { id } = await params;
  const job = await findOr404(getJobPosting(Number(id)));
  const [departments, positions] = await Promise.all([departmentOptions(false), positionOptions(false)]);
  return (
    <>
      <PageHeader
        title={`Sửa tin: ${job.title}`}
        breadcrumbs={[
          { label: 'Tuyển dụng', href: '/recruitment' },
          { label: job.code, href: `/recruitment/jobs/${job.id}` },
          { label: 'Sửa' },
        ]}
      />
      <Card>
        <EntityForm
          sections={jobPostingFormSections({ departments, positions })}
          initialValues={job as unknown as Record<string, unknown>}
          endpoint={`/api/job-postings/${job.id}`}
          method="PUT"
          redirectTo={`/recruitment/jobs/${job.id}`}
          cancelHref={`/recruitment/jobs/${job.id}`}
        />
      </Card>
    </>
  );
}
