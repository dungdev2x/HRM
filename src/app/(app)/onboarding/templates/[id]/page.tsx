import { ActionButton, DeleteButton } from '@/components/ui/ActionButton';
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

export const metadata = { title: 'Mẫu checklist' };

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
        breadcrumbs={[{ label: 'Mẫu checklist', href: '/onboarding/templates' }, { label: template.name }]}
        actions={<DeleteButton endpoint={`/api/checklist-templates/${template.id}`} redirectTo="/onboarding/templates" />}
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
                    <div className="flex justify-end gap-1">
                      {idx > 0 && (
                        <ActionButton endpoint={`/api/checklist-template-items/${i.id}/move`} body={{ direction: 'up' }} variant="ghost">
                          ↑
                        </ActionButton>
                      )}
                      {idx < items.length - 1 && (
                        <ActionButton endpoint={`/api/checklist-template-items/${i.id}/move`} body={{ direction: 'down' }} variant="ghost">
                          ↓
                        </ActionButton>
                      )}
                      <ModalForm
                        triggerLabel="Sửa"
                        triggerVariant="secondary"
                        triggerSize="sm"
                        title="Sửa công việc"
                        size="md"
                        endpoint={`/api/checklist-template-items/${i.id}`}
                        method="PUT"
                        initialValues={i as unknown as Record<string, unknown>}
                        sections={templateItemSections()}
                      />
                      <DeleteButton endpoint={`/api/checklist-template-items/${i.id}`} />
                    </div>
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
            successMessage="Đã lưu mẫu checklist"
          />
          <p className="mt-4 text-xs text-slate-500">
            Mẫu mặc định được tự áp dụng khi tạo nhân viên mới / tuyển ứng viên (tiếp nhận) và khi đơn nghỉ việc được duyệt (nghỉ việc).
          </p>
        </Card>
      </div>
    </>
  );
}
