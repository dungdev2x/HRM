import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { can } from '@/lib/permissions';
import { createEmployeeChange, listEmployeeTimeline } from '@/services/employee-change.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { employeeChangeSchema } from '@/validations/employee-change';

type Params = { id: string };

/** Dong thoi gian "Qua trinh & quyet dinh" (qua khu + cho hieu luc) */
export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const id = parseId(params.id);
    await getEmployeeForUser(id, user);
    const includeSalary = can(user.role, 'employees', 'manage') || can(user.role, 'payroll', 'manage');
    return ok(await listEmployeeTimeline(id, { includeSalary }));
  },
  { module: 'employees' },
);

/** Tao quyet dinh: hieu luc <= hom nay thi ap dung ngay, nguoc lai len lich */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const employeeId = parseId(params.id);
    const input = await parseBody(req, employeeChangeSchema);
    const result = await createEmployeeChange(employeeId, input, user, req);
    return created(
      result,
      result.status === 'applied' ? 'Đã tạo quyết định và cập nhật hồ sơ' : 'Đã lên lịch quyết định, hồ sơ sẽ tự cập nhật vào ngày hiệu lực',
    );
  },
  { module: 'employees', action: 'manage' },
);
