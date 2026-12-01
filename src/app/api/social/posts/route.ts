import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createPost, getFeedPost, listFeed } from '@/services/social.service';
import { createPostSchema } from '@/validations/social';

/** GET /api/social/posts?scope=all|department&cursor= */
export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const cursor = Number(sp.get('cursor')) || null;
    return ok(await listFeed(user, { scope: sp.get('scope') === 'department' ? 'department' : 'all', cursor }));
  },
  { module: 'social' },
);

/** POST /api/social/posts - dang bai, tra ve bai da trang tri de chen ngay vao bang tin */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, createPostSchema);
    const id = await createPost(user, input);
    await writeAudit({ user, action: 'create', entity: 'social_post', entityId: id, req });
    return created(await getFeedPost(id, user), 'Đã đăng bài');
  },
  { module: 'social' },
);
