import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { applySalaryGrade } from '@/services/salary-grade.service';
import { applySalaryGradeSchema } from '@/validations/payroll';

type Params = { id: string };

/** POST /api/salary-grades/:id/apply -> ap dung bac luong cho 1 nhan vien */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, applySalaryGradeSchema);
    await applySalaryGrade(id, input, user);
    await writeAudit({ user, action: 'apply_salary_grade', entity: 'employee', entityId: input.employee_id, changes: { salary_grade_id: id, ...input }, req });
    return ok({ id }, 'Đã áp dụng bậc lương cho nhân viên');
  },
  { module: 'payroll', action: 'manage' },
);
