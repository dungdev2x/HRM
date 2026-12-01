import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteSalaryGrade, getSalaryGrade, updateSalaryGrade } from '@/services/salary-grade.service';
import { salaryGradeSchema } from '@/validations/payroll';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getSalaryGrade(parseId(params.id))), {
  module: 'payroll',
  action: 'manage',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, salaryGradeSchema);
    const synced = await updateSalaryGrade(id, input, user);
    await writeAudit({ user, action: 'update', entity: 'salary_grade', entityId: id, changes: { ...input, synced_employees: synced }, req });
    return ok({ id, synced }, synced ? `Đã cập nhật và điều chỉnh lương cho ${synced} nhân viên` : 'Cập nhật thành công');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteSalaryGrade(id);
    await writeAudit({ user, action: 'delete', entity: 'salary_grade', entityId: id, req });
    return ok(null, 'Đã xóa bậc lương');
  },
  { module: 'payroll', action: 'manage' },
);
