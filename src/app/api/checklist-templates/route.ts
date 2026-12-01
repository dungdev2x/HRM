import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createChecklistTemplate, listChecklistTemplates } from '@/services/onboarding.service';
import { checklistTemplateSchema } from '@/validations/onboarding';

export const GET = withAuth(
  async ({ req }) => ok(await listChecklistTemplates(req.nextUrl.searchParams.get('checklist_type') ?? undefined)),
  { module: 'onboarding', action: 'manage' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, checklistTemplateSchema);
    const id = await createChecklistTemplate(input);
    await writeAudit({ user, action: 'create', entity: 'checklist_template', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'onboarding', action: 'manage' },
);
