import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { toggleReaction } from '@/services/kudos.service';
import { kudosReactionSchema } from '@/validations/engagement';

/** POST /api/kudos/:id/react { emoji } - bat / tat bieu tuong cam xuc */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const { emoji } = await parseBody(req, kudosReactionSchema);
    const active = await toggleReaction(parseId(params.id), user, emoji);
    return ok({ active });
  },
  { module: 'engagement' },
);
