import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createPosition, listPositions } from '@/services/position.service';
import { positionSchema } from '@/validations/organization';

export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await listPositions({ search: sp.get('search') ?? undefined, department_id: sp.get('department_id') ?? undefined }));
  },
  { module: 'positions' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, positionSchema);
    const id = await createPosition(input);
    await writeAudit({ user, action: 'create', entity: 'position', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'positions', action: 'manage' },
);
