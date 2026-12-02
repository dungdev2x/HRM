import { ActionMenu } from '@/components/ui/ActionMenu';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getTemplate } from '@/services/document.service';
import { employeeOptions } from '@/services/lookup.service';
import { TemplateEditor } from '../TemplateEditor';

export const metadata = { title: 'Sửa mẫu văn bản' };

export default async function EditDocumentTemplatePage({ params }: { params: PageParams }) {
  await requirePageAccess('contracts', 'manage');
  const { id } = await params;
  const [template, employees] = await Promise.all([findOr404(getTemplate(Number(id))), employeeOptions()]);
  return (
    <>
      <PageHeader
        title={template.name}
        description={`Mã ${template.code} · đã dùng cho ${template.document_count} văn bản`}
        breadcrumbs={[{ label: 'Mẫu hợp đồng', href: '/contracts/templates' }, { label: template.code }]}
        actions={
          <ActionMenu
            variant="button"
            label="Thao tác"
            items={[
              {
                kind: 'delete',
                label: 'Xóa mẫu',
                endpoint: `/api/document-templates/${template.id}`,
                redirectTo: '/contracts/templates',
                confirmTitle: 'Xóa mẫu văn bản',
                confirmMessage: `Mẫu “${template.name}” sẽ bị xóa vĩnh viễn và không thể dùng để tạo văn bản mới. Thao tác này không thể hoàn tác.`,
              },
            ]}
          />
        }
      />
      <TemplateEditor template={template} employees={employees} />
    </>
  );
}
