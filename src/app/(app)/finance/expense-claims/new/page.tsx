import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { expenseCategoryOptions } from '@/services/finance.service';
import { employeeOptions } from '@/services/lookup.service';
import { expenseClaimSections } from '../../form-config';

export const metadata = { title: 'Tạo đề nghị thanh toán' };

export default async function NewExpenseClaimPage() {
  const user = await requirePageAccess('finance');
  const canManage = can(user.role, 'finance', 'manage');
  const [categories, employees] = await Promise.all([
    expenseCategoryOptions('expense'),
    canManage ? employeeOptions() : Promise.resolve(undefined),
  ]);
  return (
    <>
      <PageHeader
        title="Tạo đề nghị thanh toán"
        breadcrumbs={[{ label: 'Đề nghị thanh toán', href: '/finance/expense-claims' }, { label: 'Tạo mới' }]}
      />
      {!user.employee_id && !canManage ? (
        <Card>
          <p className="text-sm text-slate-600">Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên nên không thể tạo đề nghị.</p>
        </Card>
      ) : (
        <Card>
          <EntityForm
            sections={expenseClaimSections({ categories, employees })}
            initialValues={{ expense_date: todayString() }}
            endpoint="/api/expense-claims"
            method="POST"
            redirectTo="/finance/expense-claims/:id"
            cancelHref="/finance/expense-claims"
            submitLabel="Gửi đề nghị"
          />
        </Card>
      )}
    </>
  );
}
