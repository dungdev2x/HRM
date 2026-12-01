import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { resolveRequesterEmployeeId } from '@/services/approval.helpers';
import { createAdjustment, listAdjustments } from '@/services/attendance-adjustment.service';
import { attendanceAdjustmentSchema } from '@/validations/attendance';

export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'attendance');
    return ok(
      await listAdjustments(scope, {
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        status: sp.get('status') ?? undefined,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
      }),
    );
  },
  { module: 'attendance' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, attendanceAdjustmentSchema);
    const employeeId = resolveRequesterEmployeeId(user, 'attendance', input.employee_id);
    const id = await createAdjustment(employeeId, input);
    await writeAudit({ user, action: 'create', entity: 'attendance_adjustment', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đơn giải trình');
  },
  { module: 'attendance' },
);
