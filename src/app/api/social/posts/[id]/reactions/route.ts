import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { getFeedPost, react } from '@/services/social.service';
import { reactionSchema } from '@/validations/social';

/** POST { reaction: 'like' | ... | null } -> tra ve bai viet da cap nhat so cam xuc */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, reactionSchema);
    await react(id, user, input.reaction);
    return ok(await getFeedPost(id, user));
  },
  { module: 'social' },
);
