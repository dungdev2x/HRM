import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { deleteTemplateItem, updateTemplateItem } from '@/services/onboarding.service';
import { checklistItemTemplateSchema } from '@/validations/onboarding';

type Params = { id: string };

export const PUT = withAuth<Params>(
  async ({ req, params }) => {
    const id = parseId(params.id);
    await updateTemplateItem(id, await parseBody(req, checklistItemTemplateSchema));
    return ok({ id }, 'Đã lưu công việc');
  },
  { module: 'onboarding', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ params }) => {
    await deleteTemplateItem(parseId(params.id));
    return ok(null, 'Đã xóa công việc');
  },
  { module: 'onboarding', action: 'manage' },
);
