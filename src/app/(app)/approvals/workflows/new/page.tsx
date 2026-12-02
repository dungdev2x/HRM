import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { linearStepsToGraph } from '@/lib/approval-graph/graph';
import type { PageSearchParams } from '@/lib/page';
import { loadOptionCatalog } from '@/services/approval-facts.service';
import { activeUserOptions, positionOptions, roleCodeOptions } from '@/services/approval-workflow.service';
import { APPROVAL_REQUEST_TYPES, type ApprovalRequestType } from '@/types/approval';
import { WorkflowDesigner } from '../designer/WorkflowDesigner';

export const metadata = { title: 'Thêm luồng phê duyệt' };

export default async function NewWorkflowPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('approvals', 'manage');
  const sp = await searchParams;
  const [roles, users, positions, catalog] = await Promise.all([roleCodeOptions(), activeUserOptions(), positionOptions(), loadOptionCatalog()]);
  const type = (APPROVAL_REQUEST_TYPES as readonly string[]).includes(sp.request_type ?? '') ? (sp.request_type as ApprovalRequestType) : 'leave';
  return (
    <>
      <PageHeader
        title="Thêm luồng phê duyệt"
        description="Vẽ sơ đồ các bước duyệt, thêm điều kiện rẽ nhánh theo dữ liệu đơn và kiểm tra bằng mô phỏng trước khi lưu."
        breadcrumbs={[{ label: 'Luồng phê duyệt', href: '/approvals/workflows' }, { label: 'Thêm mới' }]}
      />
      <WorkflowDesigner
        roles={roles}
        users={users}
        positions={positions}
        catalog={catalog}
        initialMeta={{
          request_type: type,
          name: '',
          description: '',
          condition_min_days: '',
          condition_min_amount: '',
          priority: '0',
          is_active: true,
        }}
        initialGraph={linearStepsToGraph([{ name: 'Quản lý trực tiếp', approver_type: 'direct_manager', allow_self_skip: true }])}
      />
    </>
  );
}
