import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { moveTemplateItem } from '@/services/onboarding.service';
import { moveItemSchema } from '@/validations/onboarding';

/** POST { direction: 'up' | 'down' } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params }) => {
    const input = await parseBody(req, moveItemSchema);
    await moveTemplateItem(parseId(params.id), input.direction);
    return ok(null);
  },
  { module: 'onboarding', action: 'manage' },
);
