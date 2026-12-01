import { created, parseBody, parseId, withAuth } from '@/lib/api';
import { addTemplateItem } from '@/services/onboarding.service';
import { checklistItemTemplateSchema } from '@/validations/onboarding';

/** POST /api/checklist-templates/:id/items -> them cong viec vao mau */
export const POST = withAuth<{ id: string }>(
  async ({ req, params }) => {
    const input = await parseBody(req, checklistItemTemplateSchema);
    return created({ id: await addTemplateItem(parseId(params.id), input) }, 'Đã thêm công việc');
  },
  { module: 'onboarding', action: 'manage' },
);
