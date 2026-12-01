import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { expenseCategoryOptions } from '@/services/finance.service';
import { departmentOptions } from '@/services/lookup.service';
import { budgetSections } from '../../form-config';

export const metadata = { title: 'Lập ngân sách' };

export default async function NewBudgetPage() {
  await requirePageAccess('finance', 'manage');
  const [departments, categories] = await Promise.all([departmentOptions(), expenseCategoryOptions('expense')]);
  return (
    <>
      <PageHeader title="Lập ngân sách phòng ban" breadcrumbs={[{ label: 'Ngân sách', href: '/finance/budgets' }, { label: 'Lập mới' }]} />
      <Card>
        <EntityForm
          sections={budgetSections({ departments, categories })}
          initialValues={{ year: new Date().getFullYear() }}
          endpoint="/api/department-budgets"
          method="POST"
          redirectTo="/finance/budgets"
          cancelHref="/finance/budgets"
        />
      </Card>
    </>
  );
}
