import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createChecklistManual, listChecklists, listMyTasks } from '@/services/onboarding.service';
import { createChecklistSchema } from '@/validations/onboarding';

/** GET /api/checklists?search=&checklist_type=&status=&mine=1 */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    if (sp.get('mine') === '1') return ok(await listMyTasks(user));
    return ok(
      await listChecklists(
        { search: sp.get('search') ?? undefined, checklist_type: sp.get('checklist_type') ?? undefined, status: sp.get('status') ?? undefined },
        user,
      ),
    );
  },
  { module: 'onboarding' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, createChecklistSchema);
    const id = await createChecklistManual(input, user);
    await writeAudit({ user, action: 'create', entity: 'employee_checklist', entityId: id, changes: input, req });
    return created({ id }, 'Đã tạo danh sách công việc');
  },
  { module: 'onboarding', action: 'manage' },
);
