import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { loadOptionCatalog } from '@/services/approval-facts.service';
import { activeUserOptions, getWorkflow, positionOptions, roleCodeOptions } from '@/services/approval-workflow.service';
import { linearStepsToGraph } from '@/lib/approval-graph/graph';
import { WorkflowDesigner } from '../designer/WorkflowDesigner';

export const metadata = { title: 'Sửa luồng phê duyệt' };

export default async function EditWorkflowPage({ params }: { params: PageParams }) {
  await requirePageAccess('approvals', 'manage');
  const { id } = await params;
  const [wf, roles, users, positions, catalog] = await Promise.all([
    findOr404(getWorkflow(Number(id))),
    roleCodeOptions(),
    activeUserOptions(),
    positionOptions(),
    loadOptionCatalog(),
  ]);
  return (
    <>
      <PageHeader
        title={`Sửa luồng: ${wf.name}`}
        description="Thay đổi chỉ áp dụng cho đơn gửi sau khi lưu; đơn đang chờ duyệt vẫn đi theo đường đã xác định lúc gửi."
        breadcrumbs={[{ label: 'Luồng phê duyệt', href: '/approvals/workflows' }, { label: wf.name }]}
      />
      <WorkflowDesigner
        workflowId={wf.id}
        roles={roles}
        users={users}
        positions={positions}
        catalog={catalog}
        initialMeta={{
          request_type: wf.request_type,
          name: wf.name,
          description: wf.description ?? '',
          condition_min_days: wf.condition_min_days === null ? '' : String(wf.condition_min_days),
          condition_min_amount: wf.condition_min_amount === null ? '' : String(wf.condition_min_amount),
          priority: String(wf.priority),
          is_active: wf.is_active,
        }}
        initialGraph={wf.graph ?? linearStepsToGraph(wf.steps)}
      />
    </>
  );
}
