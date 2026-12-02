import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteChecklist, getChecklist } from '@/services/onboarding.service';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getChecklist(parseId(params.id), user)), { module: 'onboarding' });

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteChecklist(id);
    await writeAudit({ user, action: 'delete', entity: 'employee_checklist', entityId: id, req });
    return ok(null, 'Đã xóa danh sách công việc');
  },
  { module: 'onboarding', action: 'manage' },
);
