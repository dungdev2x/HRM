import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { getCandidate, jobPostingOptions } from '@/services/recruitment.service';
import { candidateFormSections } from '../../../form-config';

export const metadata = { title: 'Sửa ứng viên' };

export default async function EditCandidatePage({ params }: { params: PageParams }) {
  await requirePageAccess('recruitment', 'manage');
  const { id } = await params;
  const candidate = await findOr404(getCandidate(Number(id)));
  const [jobs, employees] = await Promise.all([jobPostingOptions(), employeeOptions({ includeInactive: true })]);
  return (
    <>
      <PageHeader
        title={`Sửa ứng viên: ${candidate.full_name}`}
        breadcrumbs={[
          { label: 'Ứng viên', href: '/recruitment/candidates' },
          { label: candidate.full_name, href: `/recruitment/candidates/${candidate.id}` },
          { label: 'Sửa' },
        ]}
      />
      <Card>
        <EntityForm
          sections={candidateFormSections({ jobs, employees })}
          initialValues={candidate as unknown as Record<string, unknown>}
          endpoint={`/api/candidates/${candidate.id}`}
          method="PUT"
          redirectTo={`/recruitment/candidates/${candidate.id}`}
          cancelHref={`/recruitment/candidates/${candidate.id}`}
        />
      </Card>
    </>
  );
}
