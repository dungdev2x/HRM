import { ActionMenu } from '@/components/ui/ActionMenu';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EntityForm } from '@/components/ui/EntityForm';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getChecklistTemplate } from '@/services/onboarding.service';
import { CHECKLIST_ASSIGNEE_LABELS, CHECKLIST_TYPE_LABELS } from '@/types/onboarding';
import { checklistTemplateSections, templateItemSections } from '../form-config';

export const metadata = { title: 'Mẫu danh sách công việc' };

function offsetLabel(days: number): string {
  if (days === 0) return 'Đúng ngày mốc';
  return days < 0 ? `${-days} ngày trước` : `${days} ngày sau`;
}

export default async function ChecklistTemplateDetailPage({ params }: { params: PageParams }) {
  await requirePageAccess('onboarding', 'manage');
  const { id } = await params;
  const { template, items } = await findOr404(getChecklistTemplate(Number(id)));

  return (
    <>
      <PageHeader
        title={template.name}
        description={CHECKLIST_TYPE_LABELS[template.checklist_type]}
        breadcrumbs={[{ label: 'Mẫu danh sách công việc', href: '/onboarding/templates' }, { label: template.name }]}
        actions={
          <ActionMenu
            variant="button"
            label="Thao tác"
            items={[
              {
                kind: 'delete',
                label: 'Xóa mẫu',
                endpoint: `/api/checklist-templates/${template.id}`,
                redirectTo: '/onboarding/templates',
                confirmTitle: 'Xóa mẫu danh sách công việc',
                confirmMessage: `Mẫu “${template.name}” cùng danh sách công việc trong mẫu sẽ bị xóa vĩnh viễn. Các danh sách công việc đã tạo từ mẫu này không bị ảnh hưởng.`,
              },
            ]}
          />
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          flush
          title={`Công việc (${items.length})`}
          actions={
            <ModalForm
              triggerLabel="+ Thêm việc"
              triggerSize="sm"
              title="Thêm công việc vào mẫu"
              size="md"
              endpoint={`/api/checklist-templates/${template.id}/items`}
              method="POST"
              initialValues={{ assignee_type: 'hr', due_offset_days: 0 }}
              sections={templateItemSections()}
            />
          }
        >
          <div data-tour="checklist-template-items">
            <DataTable
              rows={items}
              rowKey={(i) => i.id}
              emptyText="Mẫu chưa có công việc"
              columns={[
                { key: 'sort_order', header: '#', render: (_i, idx) => idx + 1 },
                {
                  key: 'title',
                  header: 'Công việc',
                  render: (i) => (
                    <div>
                      <p className="font-medium text-slate-800">{i.title}</p>
                      {i.description && <p className="text-xs text-slate-500">{i.description}</p>}
                    </div>
                  ),
                },
                { key: 'assignee_type', header: 'Phụ trách', render: (i) => CHECKLIST_ASSIGNEE_LABELS[i.assignee_type] },
                { key: 'due_offset_days', header: 'Hạn', render: (i) => offsetLabel(i.due_offset_days) },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (i, idx) => (
                    <ActionMenu
                      items={[
                        idx > 0 && {
                          kind: 'action',
                          label: 'Chuyển lên trên',
                          endpoint: `/api/checklist-template-items/${i.id}/move`,
                          body: { direction: 'up' },
                        },
                        idx < items.length - 1 && {
                          kind: 'action',
                          label: 'Chuyển xuống dưới',
                          endpoint: `/api/checklist-template-items/${i.id}/move`,
                          body: { direction: 'down' },
                        },
                        {
                          kind: 'modal',
                          label: 'Chỉnh sửa',
                          icon: 'edit',
                          form: {
                            title: 'Sửa công việc',
                            size: 'md',
                            endpoint: `/api/checklist-template-items/${i.id}`,
                            method: 'PUT',
                            initialValues: i as unknown as Record<string, unknown>,
                            sections: templateItemSections(),
                          },
                        },
                        { kind: 'separator' },
                        {
                          kind: 'delete',
                          endpoint: `/api/checklist-template-items/${i.id}`,
                          confirmTitle: 'Xóa công việc khỏi mẫu',
                          confirmMessage: `Công việc “${i.title}” sẽ bị xóa khỏi mẫu danh sách công việc. Thao tác này không thể hoàn tác.`,
                        },
                      ]}
                    />
                  ),
                },
              ]}
            />
          </div>
        </Card>
        <Card title="Thông tin mẫu">
          <EntityForm
            endpoint={`/api/checklist-templates/${template.id}`}
            method="PUT"
            initialValues={template as unknown as Record<string, unknown>}
            sections={checklistTemplateSections()}
            successMessage="Đã lưu mẫu danh sách công việc"
          />
          <p className="mt-4 text-xs text-slate-500">
            Mẫu mặc định tự áp dụng khi thêm nhân viên mới hoặc tuyển ứng viên (tiếp nhận) và khi đơn nghỉ việc được duyệt (nghỉ việc).
          </p>
        </Card>
      </div>
    </>
  );
}
