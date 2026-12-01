import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { resolveRequesterEmployeeId } from '@/services/approval.helpers';
import { createLeaveRequest, listLeaveRequests } from '@/services/leave-request.service';
import { leaveRequestSchema } from '@/validations/leave';

export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'leave');
    return ok(
      await listLeaveRequests(scope, {
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        status: sp.get('status') ?? undefined,
        leave_type_id: sp.get('leave_type_id') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
      }),
    );
  },
  { module: 'leave' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, leaveRequestSchema);
    const employeeId = resolveRequesterEmployeeId(user, 'leave', input.employee_id);
    const id = await createLeaveRequest(employeeId, input);
    await writeAudit({ user, action: 'create', entity: 'leave_request', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đơn nghỉ phép');
  },
  { module: 'leave' },
);
