import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { expenseCategoryOptions, getBudget } from '@/services/finance.service';
import { departmentOptions } from '@/services/lookup.service';
import { budgetSections } from '../../../form-config';

export const metadata = { title: 'Sửa ngân sách' };

export default async function EditBudgetPage({ params }: { params: PageParams }) {
  await requirePageAccess('finance', 'manage');
  const { id } = await params;
  const budget = await findOr404(getBudget(Number(id)));
  const [departments, categories] = await Promise.all([departmentOptions(false), expenseCategoryOptions('expense')]);
  return (
    <>
      <PageHeader
        title={`Sửa ngân sách: ${budget.department_name}`}
        breadcrumbs={[{ label: 'Ngân sách', href: '/finance/budgets' }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={budgetSections({ departments, categories })}
          initialValues={budget as unknown as Record<string, unknown>}
          endpoint={`/api/department-budgets/${id}`}
          method="PUT"
          redirectTo={`/finance/budgets?year=${budget.year}`}
          cancelHref="/finance/budgets"
        />
      </Card>
    </>
  );
}
