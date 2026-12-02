import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteChecklistTemplate, getChecklistTemplate, updateChecklistTemplate } from '@/services/onboarding.service';
import { checklistTemplateSchema } from '@/validations/onboarding';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getChecklistTemplate(parseId(params.id))), {
  module: 'onboarding',
  action: 'manage',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, checklistTemplateSchema);
    await updateChecklistTemplate(id, input);
    await writeAudit({ user, action: 'update', entity: 'checklist_template', entityId: id, changes: input, req });
    return ok({ id }, 'Đã lưu mẫu danh sách công việc');
  },
  { module: 'onboarding', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteChecklistTemplate(id);
    await writeAudit({ user, action: 'delete', entity: 'checklist_template', entityId: id, req });
    return ok(null, 'Đã xóa mẫu danh sách công việc');
  },
  { module: 'onboarding', action: 'manage' },
);
