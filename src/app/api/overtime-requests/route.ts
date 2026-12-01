import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { getAccessScope } from '@/lib/scope';
import { resolveRequesterEmployeeId } from '@/services/approval.helpers';
import { createOvertimeRequest, listOvertimeRequests } from '@/services/overtime.service';
import { overtimeRequestSchema } from '@/validations/leave';

export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const scope = await getAccessScope(user, 'overtime');
    return ok(
      await listOvertimeRequests(scope, {
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        status: sp.get('status') ?? undefined,
        overtime_type: sp.get('overtime_type') ?? undefined,
        department_id: sp.get('department_id') ?? undefined,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
      }),
    );
  },
  { module: 'overtime' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, overtimeRequestSchema);
    const employeeId = resolveRequesterEmployeeId(user, 'overtime', input.employee_id);
    const id = await createOvertimeRequest(employeeId, input);
    await writeAudit({ user, action: 'create', entity: 'overtime_request', entityId: id, changes: input, req });
    return created({ id }, 'Đã gửi đơn làm thêm giờ');
  },
  { module: 'overtime' },
);
