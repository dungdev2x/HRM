import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deletePost } from '@/services/social.service';

export const DELETE = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deletePost(id, user);
    await writeAudit({ user, action: 'delete', entity: 'social_post', entityId: id, req });
    return ok(null, 'Đã xóa bài viết');
  },
  { module: 'social' },
);
