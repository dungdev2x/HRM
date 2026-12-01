import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createShift, listShifts } from '@/services/shift.service';
import { workShiftSchema } from '@/validations/attendance';

export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await listShifts({ search: sp.get('search') ?? undefined, is_active: sp.get('is_active') ?? undefined }));
  },
  { module: 'shifts' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, workShiftSchema);
    const id = await createShift(input);
    await writeAudit({ user, action: 'create', entity: 'work_shift', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'shifts', action: 'manage' },
);
