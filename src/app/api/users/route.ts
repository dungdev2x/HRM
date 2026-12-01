import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createUser, listUsers } from '@/services/user.service';
import { createUserSchema } from '@/validations/user';

export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listUsers(
        { search: q.search, role: sp.get('role') ?? undefined, is_active: sp.get('is_active') ?? undefined },
        q.page,
        q.pageSize,
      ),
    );
  },
  { module: 'users' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, createUserSchema);
    const id = await createUser(input, user);
    const { password: _omit, ...safe } = input;
    void _omit;
    await writeAudit({ user, action: 'create', entity: 'user', entityId: id, changes: safe, req });
    return created({ id });
  },
  { module: 'users', action: 'manage' },
);
