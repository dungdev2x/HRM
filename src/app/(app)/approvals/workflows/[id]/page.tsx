import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { activeUserOptions, getWorkflow, roleCodeOptions } from '@/services/approval-workflow.service';
import { WorkflowEditor } from '../WorkflowEditor';

export const metadata = { title: 'Sửa luồng phê duyệt' };

export default async function EditWorkflowPage({ params }: { params: PageParams }) {
  await requirePageAccess('approvals', 'manage');
  const { id } = await params;
  const [wf, roles, users] = await Promise.all([findOr404(getWorkflow(Number(id))), roleCodeOptions(), activeUserOptions()]);
  return (
    <>
      <PageHeader title={`Sửa luồng: ${wf.name}`} breadcrumbs={[{ label: 'Luồng phê duyệt', href: '/approvals/workflows' }, { label: wf.name }]} />
      <WorkflowEditor
        workflowId={wf.id}
        roles={roles}
        users={users}
        initial={{
          request_type: wf.request_type,
          name: wf.name,
          description: wf.description ?? '',
          condition_min_days: wf.condition_min_days === null ? '' : String(wf.condition_min_days),
          condition_min_amount: wf.condition_min_amount === null ? '' : String(wf.condition_min_amount),
          priority: String(wf.priority),
          is_active: wf.is_active,
          steps: wf.steps.map((s) => ({
            name: s.name,
            approver_type: s.approver_type,
            role_code: s.role_code ?? '',
            user_id: s.user_id ? String(s.user_id) : '',
            allow_self_skip: s.allow_self_skip,
          })),
        }}
      />
    </>
  );
}
