import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createJobHistory, listJobHistories } from '@/services/employee-profile.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { jobHistorySchema } from '@/validations/employee';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const id = parseId(params.id);
    await getEmployeeForUser(id, user);
    return ok(await listJobHistories(id));
  },
  { module: 'employees' },
);

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const employeeId = parseId(params.id);
    const input = await parseBody(req, jobHistorySchema);
    const id = await createJobHistory(employeeId, input, user);
    await writeAudit({ user, action: 'create', entity: 'employee_job_history', entityId: id, changes: { employee_id: employeeId, ...input }, req });
    return created({ id }, 'Đã ghi nhận quá trình công tác');
  },
  { module: 'employees', action: 'manage' },
);
