import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { createResignation, listResignations } from '@/services/resignation.service';
import type { ResignationStatus } from '@/types';
import { resignationSchema } from '@/validations/resignation';

export const GET = withAuth(
  async ({ req, user }) => {
    const sp = req.nextUrl.searchParams;
    const { page, pageSize } = parseListQuery(req);
    const scope = await getAccessScope(user, 'resignations');
    return ok(
      await listResignations(
        { search: sp.get('search') ?? undefined, status: (sp.get('status') || undefined) as ResignationStatus | undefined },
        scope,
        page,
        pageSize,
      ),
    );
  },
  { module: 'resignations' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, resignationSchema);
    const scope = await getAccessScope(user, 'resignations');
    const id = await createResignation(input, user, scope);
    await writeAudit({ user, action: 'create', entity: 'resignation', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đơn xin nghỉ việc');
  },
  { module: 'resignations' },
);
