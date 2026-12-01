import { ok, parseId, withAuth } from '@/lib/api';
import { deleteComment } from '@/services/social.service';

export const DELETE = withAuth<{ id: string }>(
  async ({ params, user }) => {
    await deleteComment(parseId(params.id), user);
    return ok(null, 'Đã xóa bình luận');
  },
  { module: 'social' },
);
