import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { employeeOptions } from '@/services/lookup.service';
import { TemplateEditor } from '../TemplateEditor';

export const metadata = { title: 'Tạo mẫu văn bản' };

export default async function NewDocumentTemplatePage() {
  await requirePageAccess('contracts', 'manage');
  const employees = await employeeOptions();
  return (
    <>
      <PageHeader title="Tạo mẫu văn bản" breadcrumbs={[{ label: 'Mẫu hợp đồng', href: '/contracts/templates' }, { label: 'Tạo mới' }]} />
      <TemplateEditor template={null} employees={employees} />
    </>
  );
}
