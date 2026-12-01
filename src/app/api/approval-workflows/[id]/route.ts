import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteWorkflow, getWorkflow, saveWorkflow } from '@/services/approval-workflow.service';
import { workflowSchema } from '@/validations/approval';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getWorkflow(parseId(params.id))), {
  module: 'approvals',
  action: 'manage',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, workflowSchema);
    await saveWorkflow(input, id);
    await writeAudit({ user, action: 'update', entity: 'approval_workflow', entityId: id, changes: input, req });
    return ok({ id }, 'Đã lưu luồng duyệt. Đơn đang chờ duyệt vẫn theo các bước cũ.');
  },
  { module: 'approvals', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteWorkflow(id);
    await writeAudit({ user, action: 'delete', entity: 'approval_workflow', entityId: id, req });
    return ok(null, 'Đã xóa luồng duyệt');
  },
  { module: 'approvals', action: 'manage' },
);
