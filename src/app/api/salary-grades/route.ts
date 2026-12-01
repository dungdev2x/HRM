import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createSalaryGrade, listSalaryGrades } from '@/services/salary-grade.service';
import { salaryGradeSchema } from '@/validations/payroll';

export const GET = withAuth(async () => ok(await listSalaryGrades()), { module: 'payroll', action: 'manage' });

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, salaryGradeSchema);
    const id = await createSalaryGrade(input);
    await writeAudit({ user, action: 'create', entity: 'salary_grade', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'payroll', action: 'manage' },
);
