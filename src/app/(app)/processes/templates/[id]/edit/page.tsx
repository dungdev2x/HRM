import { ActionMenu } from '@/components/ui/ActionMenu';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { activeUserOptions, roleCodeOptions } from '@/services/approval-workflow.service';
import { getProcessTemplate } from '@/services/process.service';
import { toEditorData } from '../../editor-data';
import { ProcessTemplateEditor } from '../../ProcessTemplateEditor';

export const metadata = { title: 'Sửa mẫu quy trình' };

export default async function EditProcessTemplatePage({ params }: { params: PageParams }) {
  await requirePageAccess('processes', 'manage');
  const { id } = await params;
  const t = await findOr404(getProcessTemplate(Number(id)));
  const [roles, users] = await Promise.all([roleCodeOptions(), activeUserOptions()]);
  const data = toEditorData(t);

  return (
    <>
      <PageHeader
        title={t.name}
        description={`${t.code} · ${t.instance_count} phiếu đã tạo${t.running_count ? `, ${t.running_count} đang chạy (giữ nguyên các bước cũ khi bạn sửa mẫu)` : ''}`}
        breadcrumbs={[{ label: 'Mẫu quy trình', href: '/processes/templates' }, { label: t.name }]}
        actions={
          <ActionMenu
            variant="button"
            label="Thao tác"
            items={[
              { kind: 'link', label: 'Xem phiếu đã tạo', icon: 'view', href: `/processes?template_id=${t.id}` },
              { kind: 'link', label: 'Nhân bản', icon: 'copy', href: `/processes/templates/new?from=${t.id}` },
              { kind: 'separator' },
              {
                kind: 'delete',
                endpoint: `/api/processes/templates/${t.id}`,
                redirectTo: '/processes/templates',
                confirmTitle: 'Xóa mẫu quy trình',
                confirmMessage: `Mẫu “${t.name}” sẽ bị xóa vĩnh viễn.${t.instance_count > 0 ? ` ${t.instance_count} phiếu đã tạo từ mẫu vẫn được giữ nguyên.` : ''}`,
              },
            ]}
          />
        }
      />
      <ProcessTemplateEditor templateId={t.id} initialMeta={data.meta} initialSteps={data.steps} roles={roles} users={users} />
    </>
  );
}
