import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createLeaveType, listLeaveTypes } from '@/services/leave-type.service';
import { leaveTypeSchema } from '@/validations/leave';

export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await listLeaveTypes({ search: sp.get('search') ?? undefined, is_active: sp.get('is_active') ?? undefined }));
  },
  { module: 'leave' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, leaveTypeSchema);
    const id = await createLeaveType(input);
    await writeAudit({ user, action: 'create', entity: 'leave_type', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'leave', action: 'manage' },
);
