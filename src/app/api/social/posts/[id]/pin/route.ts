import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { setPinned } from '@/services/social.service';
import { pinSchema } from '@/validations/social';

export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const input = await parseBody(req, pinSchema);
    await setPinned(parseId(params.id), user, input.is_pinned);
    return ok(null, input.is_pinned ? 'Đã ghim bài viết' : 'Đã bỏ ghim');
  },
  { module: 'social', action: 'manage' },
);
