import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getExpenseCategory } from '@/services/finance.service';
import { expenseCategorySections } from '../../../form-config';

export const metadata = { title: 'Sửa danh mục thu chi' };

export default async function EditExpenseCategoryPage({ params }: { params: PageParams }) {
  await requirePageAccess('finance', 'manage');
  const { id } = await params;
  const category = await findOr404(getExpenseCategory(Number(id)));
  return (
    <>
      <PageHeader
        title={`Sửa danh mục: ${category.name}`}
        breadcrumbs={[{ label: 'Danh mục thu chi', href: '/finance/categories' }, { label: category.name }]}
      />
      <Card>
        <EntityForm
          sections={expenseCategorySections()}
          initialValues={category as unknown as Record<string, unknown>}
          endpoint={`/api/expense-categories/${id}`}
          method="PUT"
          redirectTo="/finance/categories"
          cancelHref="/finance/categories"
        />
      </Card>
    </>
  );
}
