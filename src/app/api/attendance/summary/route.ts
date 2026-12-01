import { ok, withAuth } from '@/lib/api';
import { getAccessScope } from '@/lib/scope';
import { getMonthlySummary } from '@/services/attendance.service';
import { parseSummaryParams } from './params';

/** GET /api/attendance/summary?year=&month=&department_id= */
export const GET = withAuth(
  async ({ req, user }) => {
    const { year, month, departmentId } = parseSummaryParams(req.nextUrl.searchParams);
    const scope = await getAccessScope(user, 'attendance');
    const ids = scope.kind === 'all' ? null : scope.kind === 'team' ? scope.employeeIds : [scope.employeeId ?? -1];
    return ok(await getMonthlySummary(year, month, departmentId, ids));
  },
  { module: 'attendance', action: 'approve' },
);
