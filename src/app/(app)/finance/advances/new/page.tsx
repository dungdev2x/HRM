import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { queryScalar } from '@/lib/db';
import { formatCurrency, todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { getMaxAdvancePercent } from '@/services/salary-advance.service';
import { salaryAdvanceSections } from '../../form-config';

export const metadata = { title: 'Đề nghị tạm ứng lương' };

export default async function NewSalaryAdvancePage() {
  const user = await requirePageAccess('finance');
  const canManage = can(user.role, 'finance', 'manage');
  const [percent, employees, baseSalary] = await Promise.all([
    getMaxAdvancePercent(),
    canManage ? employeeOptions() : Promise.resolve(undefined),
    user.employee_id
      ? queryScalar<number>('SELECT base_salary FROM employees WHERE id = ?', [user.employee_id])
      : Promise.resolve(null),
  ]);
  const maxHint =
    baseSalary !== null && !canManage
      ? `Tối đa ${percent}% lương cơ bản: ${formatCurrency(Math.floor((Number(baseSalary) * percent) / 100))}`
      : `Tối đa ${percent}% lương cơ bản của nhân viên`;

  return (
    <>
      <PageHeader title="Đề nghị tạm ứng lương" breadcrumbs={[{ label: 'Tạm ứng lương', href: '/finance/advances' }, { label: 'Tạo mới' }]} />
      {!user.employee_id && !canManage ? (
        <Card>
          <p className="text-sm text-slate-600">Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên nên không thể đề nghị tạm ứng.</p>
        </Card>
      ) : (
        <Card>
          <EntityForm
            sections={salaryAdvanceSections({ employees, maxHint })}
            initialValues={{ request_date: todayString() }}
            endpoint="/api/salary-advances"
            method="POST"
            redirectTo="/finance/advances"
            cancelHref="/finance/advances"
            submitLabel="Gửi đề nghị"
          />
        </Card>
      )}
    </>
  );
}
