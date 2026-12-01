import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { jobPostingOptions } from '@/services/recruitment.service';
import { candidateFormSections } from '../../form-config';

export const metadata = { title: 'Thêm ứng viên' };

export default async function NewCandidatePage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('recruitment', 'manage');
  const sp = await searchParams;
  const jobId = spNumber(sp.job_posting_id);
  const [jobs, employees] = await Promise.all([jobPostingOptions(), employeeOptions()]);
  const back = jobId ? `/recruitment/jobs/${jobId}` : '/recruitment/candidates';
  return (
    <>
      <PageHeader
        title="Thêm ứng viên"
        breadcrumbs={[
          { label: 'Tuyển dụng', href: '/recruitment' },
          { label: 'Ứng viên', href: '/recruitment/candidates' },
          { label: 'Thêm mới' },
        ]}
      />
      <Card>
        <EntityForm
          sections={candidateFormSections({ jobs, employees })}
          initialValues={{ job_posting_id: jobId ?? null, source: 'website', stage: 'applied', applied_at: todayString() }}
          endpoint="/api/candidates"
          method="POST"
          redirectTo="/recruitment/candidates/:id"
          cancelHref={back}
        />
      </Card>
    </>
  );
}
