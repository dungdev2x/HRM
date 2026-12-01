import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { expenseCategorySections } from '../../form-config';

export const metadata = { title: 'Thêm danh mục thu chi' };

export default async function NewExpenseCategoryPage() {
  await requirePageAccess('finance', 'manage');
  return (
    <>
      <PageHeader
        title="Thêm danh mục thu chi"
        breadcrumbs={[{ label: 'Danh mục thu chi', href: '/finance/categories' }, { label: 'Thêm mới' }]}
      />
      <Card>
        <EntityForm
          sections={expenseCategorySections()}
          initialValues={{ category_type: 'expense', is_active: true }}
          endpoint="/api/expense-categories"
          method="POST"
          redirectTo="/finance/categories"
          cancelHref="/finance/categories"
        />
      </Card>
    </>
  );
}
