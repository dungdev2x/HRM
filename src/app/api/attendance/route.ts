import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { createAttendanceRecord, listAttendance } from '@/services/attendance.service';
import { attendanceRecordSchema } from '@/validations/attendance';

/** GET /api/attendance?from=&to=&department_id=&employee_id=&status=&search=&page= */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'attendance');
    return ok(
      await listAttendance(scope, {
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
        employee_id: sp.get('employee_id') ?? undefined,
        status: sp.get('status') ?? undefined,
      }),
    );
  },
  { module: 'attendance' },
);

/** POST /api/attendance - HR nhap cham cong thu cong */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, attendanceRecordSchema);
    const id = await createAttendanceRecord(input);
    await writeAudit({ user, action: 'create', entity: 'attendance_record', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'attendance', action: 'manage' },
);
