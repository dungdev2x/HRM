import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { activeUserOptions, roleCodeOptions } from '@/services/approval-workflow.service';
import { APPROVAL_REQUEST_TYPES, type ApprovalRequestType } from '@/types/approval';
import { WorkflowEditor } from '../WorkflowEditor';

export const metadata = { title: 'Thêm luồng phê duyệt' };

export default async function NewWorkflowPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('approvals', 'manage');
  const sp = await searchParams;
  const [roles, users] = await Promise.all([roleCodeOptions(), activeUserOptions()]);
  const type = (APPROVAL_REQUEST_TYPES as readonly string[]).includes(sp.request_type ?? '') ? (sp.request_type as ApprovalRequestType) : 'leave';
  return (
    <>
      <PageHeader title="Thêm luồng phê duyệt" breadcrumbs={[{ label: 'Luồng phê duyệt', href: '/approvals/workflows' }, { label: 'Thêm mới' }]} />
      <WorkflowEditor
        roles={roles}
        users={users}
        initial={{
          request_type: type,
          name: '',
          description: '',
          condition_min_days: '',
          condition_min_amount: '',
          priority: '0',
          is_active: true,
          steps: [{ name: 'Quản lý trực tiếp', approver_type: 'direct_manager', role_code: '', user_id: '', allow_self_skip: true }],
        }}
      />
    </>
  );
}
