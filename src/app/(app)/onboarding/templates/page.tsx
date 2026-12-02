import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, BooleanBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { listChecklistTemplates } from '@/services/onboarding.service';
import { CHECKLIST_TYPE_LABELS } from '@/types/onboarding';
import { checklistTemplateSections } from './form-config';

export const metadata = { title: 'Mẫu checklist' };

export default async function ChecklistTemplatesPage() {
  await requirePageAccess('onboarding', 'manage');
  const rows = await listChecklistTemplates();
  return (
    <>
      <PageHeader
        title="Mẫu checklist"
        description="Danh sách việc chuẩn khi tiếp nhận nhân viên mới và khi nhân viên nghỉ việc"
        actions={
          <span data-tour="checklist-template-create">
            <ModalForm
              triggerLabel="+ Tạo mẫu"
              title="Tạo mẫu checklist"
              size="md"
              endpoint="/api/checklist-templates"
              method="POST"
              redirectTo="/onboarding/templates/:id"
              initialValues={{ checklist_type: 'onboarding', is_active: true }}
              sections={checklistTemplateSections()}
            />
          </span>
        }
      />
      <Card flush>
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          emptyText="Chưa có mẫu checklist"
          columns={[
            {
              key: 'name',
              header: 'Tên mẫu',
              render: (r) => (
                <div>
                  <Link href={`/onboarding/templates/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.name}
                  </Link>
                  {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                </div>
              ),
            },
            { key: 'checklist_type', header: 'Loại', render: (r) => <Badge tone={r.checklist_type === 'onboarding' ? 'blue' : 'orange'}>{CHECKLIST_TYPE_LABELS[r.checklist_type]}</Badge> },
            { key: 'item_count', header: 'Số việc', align: 'right' },
            { key: 'is_default', header: 'Mặc định', render: (r) => (r.is_default ? <Badge tone="green">Mặc định</Badge> : '—') },
            { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Đang dùng" no="Ngừng" /> },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (r) => (
                <ActionMenu
                  items={[
                    { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/onboarding/templates/${r.id}` },
                    { kind: 'separator' },
                    {
                      kind: 'delete',
                      endpoint: `/api/checklist-templates/${r.id}`,
                      confirmTitle: 'Xóa mẫu checklist',
                      confirmMessage: `Mẫu “${r.name}” cùng danh sách công việc trong mẫu sẽ bị xóa vĩnh viễn. Các checklist đã tạo từ mẫu này không bị ảnh hưởng.`,
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
