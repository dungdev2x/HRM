import { withAuth } from '@/lib/api';
import { getAccessScope } from '@/lib/scope';
import { getMonthlyGrid, gridToCsv } from '@/services/attendance.service';
import { parseSummaryParams } from '../params';

/** GET /api/attendance/summary/export?year=&month=&department_id= -> file CSV bang cong */
export const GET = withAuth(
  async ({ req, user }) => {
    const { year, month, departmentId } = parseSummaryParams(req.nextUrl.searchParams);
    const scope = await getAccessScope(user, 'attendance');
    const ids = scope.kind === 'all' ? null : scope.kind === 'team' ? scope.employeeIds : [scope.employeeId ?? -1];
    const grid = await getMonthlyGrid(year, month, departmentId, ids);
    const filename = `bang-cong-${year}-${String(month).padStart(2, '0')}.csv`;
    return new Response(gridToCsv(grid), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  },
  { module: 'attendance', action: 'approve' },
);
