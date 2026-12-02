import { EmptyState } from '@/components/ui/misc';
import { LinkButton } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { templateOptions } from '@/services/document.service';
import { employeeOptions } from '@/services/lookup.service';
import { DocumentCreator } from '../DocumentCreator';

export const metadata = { title: 'Tạo văn bản từ mẫu' };

export default async function NewDocumentPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('contracts', 'manage');
  const sp = await searchParams;
  const [templates, employees] = await Promise.all([templateOptions(), employeeOptions({ includeInactive: true })]);
  return (
    <>
      <PageHeader title="Tạo văn bản từ mẫu" breadcrumbs={[{ label: 'Văn bản', href: '/contracts/documents' }, { label: 'Tạo mới' }]} />
      {templates.length === 0 ? (
        <EmptyState title="Chưa có mẫu văn bản nào" description="Tạo mẫu văn bản trước khi tạo văn bản cho nhân viên" action={<LinkButton href="/contracts/templates/new">+ Tạo mẫu</LinkButton>} />
      ) : (
        <DocumentCreator
          templates={templates}
          employees={employees}
          initialEmployeeId={sp.employee_id ?? (employees[0] ? String(employees[0].value) : '')}
          initialContractId={sp.contract_id ?? ''}
        />
      )}
    </>
  );
}
