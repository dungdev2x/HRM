import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { can } from '@/lib/permissions';
import { getInterview, recordInterviewResult } from '@/services/recruitment.service';
import { interviewResultSchema } from '@/validations/recruitment';

/** POST /api/interviews/:id/result - HR hoac chinh nguoi phong van ghi ket qua */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const interview = await getInterview(id);
    const isInterviewer = user.employee_id !== null && interview.interviewer_id === user.employee_id;
    if (!can(user.role, 'recruitment', 'manage') && !isInterviewer) throw new ForbiddenError();
    const input = await parseBody(req, interviewResultSchema);
    await recordInterviewResult(id, input);
    await writeAudit({ user, action: 'record_result', entity: 'interview', entityId: id, changes: input, req });
    return ok({ id }, 'Đã ghi nhận kết quả phỏng vấn');
  },
  { module: 'recruitment' },
);
