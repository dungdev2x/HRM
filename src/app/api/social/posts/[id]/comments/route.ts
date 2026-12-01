import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { addComment, listComments } from '@/services/social.service';
import { commentSchema } from '@/validations/social';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await listComments(parseId(params.id), user)), { module: 'social' });

/** POST -> tra ve danh sach binh luan moi nhat */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, commentSchema);
    await addComment(id, user, input);
    return created(await listComments(id, user), 'Đã bình luận');
  },
  { module: 'social' },
);
