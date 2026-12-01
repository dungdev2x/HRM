import { created, ok, parseBody, withAuth } from '@/lib/api';
import { createKudos, listKudos } from '@/services/kudos.service';
import { kudosSchema } from '@/validations/engagement';

export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    return ok(
      await listKudos(user, {
        tag: sp.get('tag') ?? undefined,
        department_id: Number(sp.get('department_id')) || undefined,
      }),
    );
  },
  { module: 'engagement' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const id = await createKudos(user, await parseBody(req, kudosSchema));
    return created({ id }, 'Đã gửi lời cảm ơn');
  },
  { module: 'engagement' },
);
