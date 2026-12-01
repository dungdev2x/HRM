import { withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { todayString } from '@/lib/format';
import { employeesToCsv, getEmployeeScope, listEmployeesForExport } from '@/services/employee.service';
import { parseEmployeeFilter } from '../filter';

/** GET /api/employees/export -> file CSV (UTF-8 BOM) */
export const GET = withAuth(
  async ({ req, user }) => {
    const scope = await getEmployeeScope(user);
    const rows = await listEmployeesForExport(parseEmployeeFilter(req), scope);
    await writeAudit({ user, action: 'export', entity: 'employee', description: `Xuất ${rows.length} nhân viên`, req });
    return new Response(employeesToCsv(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="nhan-vien-${todayString()}.csv"`,
      },
    });
  },
  { module: 'employees' },
);
