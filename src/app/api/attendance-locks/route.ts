import { z } from 'zod';
import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { optionalString } from '@/lib/validation';
import { listLocks, lockMonth, unlockMonth } from '@/services/attendance-lock.service';

const lockSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  note: optionalString(255),
});

/** GET /api/attendance-locks?year= */
export const GET = withAuth(
  async ({ req }) => ok(await listLocks(Number(req.nextUrl.searchParams.get('year')) || undefined)),
  { module: 'attendance', action: 'approve' },
);

/** POST /api/attendance-locks { year, month, note } - khoa cong thang */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, lockSchema);
    await lockMonth(input.year, input.month, user.id, input.note);
    await writeAudit({ user, action: 'lock', entity: 'attendance_month', description: `Khóa công tháng ${input.month}/${input.year}`, req });
    return ok(input, `Đã khóa công tháng ${input.month}/${input.year}`);
  },
  { module: 'attendance', action: 'manage' },
);

/** DELETE /api/attendance-locks { year, month } - mo khoa */
export const DELETE = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, lockSchema);
    await unlockMonth(input.year, input.month);
    await writeAudit({ user, action: 'unlock', entity: 'attendance_month', description: `Mở khóa công tháng ${input.month}/${input.year}`, req });
    return ok(input, `Đã mở khóa công tháng ${input.month}/${input.year}`);
  },
  { module: 'attendance', action: 'manage' },
);
