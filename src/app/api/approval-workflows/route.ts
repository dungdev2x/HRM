import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { listWorkflows, saveWorkflow } from '@/services/approval-workflow.service';
import { workflowSchema } from '@/validations/approval';

export const GET = withAuth(
  async ({ req }) => ok(await listWorkflows(req.nextUrl.searchParams.get('request_type') ?? undefined)),
  { module: 'approvals', action: 'manage' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, workflowSchema);
    const id = await saveWorkflow(input);
    await writeAudit({ user, action: 'create', entity: 'approval_workflow', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'approvals', action: 'manage' },
);
