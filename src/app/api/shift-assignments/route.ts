import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createShiftAssignment, listShiftAssignments } from '@/services/shift.service';
import { shiftAssignmentSchema } from '@/validations/attendance';

export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listShiftAssignments({
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        shift_id: sp.get('shift_id') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
      }),
    );
  },
  { module: 'shifts' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, shiftAssignmentSchema);
    const id = await createShiftAssignment(input);
    await writeAudit({ user, action: 'create', entity: 'shift_assignment', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'shifts', action: 'manage' },
);
