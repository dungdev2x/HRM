import { created, parseBody, parseId, withAuth } from '@/lib/api';
import { addChecklistItem } from '@/services/onboarding.service';
import { addChecklistItemSchema } from '@/validations/onboarding';

/** POST /api/checklists/:id/items -> them cong viec phat sinh */
export const POST = withAuth<{ id: string }>(
  async ({ req, params }) => {
    const input = await parseBody(req, addChecklistItemSchema);
    return created({ id: await addChecklistItem(parseId(params.id), input) }, 'Đã thêm công việc');
  },
  { module: 'onboarding', action: 'manage' },
);
