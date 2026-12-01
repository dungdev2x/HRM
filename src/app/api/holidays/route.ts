import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createHoliday, listHolidays } from '@/services/holiday.service';
import { holidaySchema } from '@/validations/attendance';

export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(await listHolidays({ year: sp.get('year') ?? undefined, search: sp.get('search') ?? undefined }));
  },
  { module: 'holidays' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, holidaySchema);
    const id = await createHoliday(input);
    await writeAudit({ user, action: 'create', entity: 'holiday', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'holidays', action: 'manage' },
);
