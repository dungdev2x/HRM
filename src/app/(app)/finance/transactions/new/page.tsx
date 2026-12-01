import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { expenseCategoryOptions } from '@/services/finance.service';
import { departmentOptions, employeeOptions } from '@/services/lookup.service';
import { transactionSections } from '../../form-config';

export const metadata = { title: 'Ghi thu/chi' };

export default async function NewTransactionPage() {
  await requirePageAccess('finance', 'manage');
  const [categories, departments, employees] = await Promise.all([expenseCategoryOptions(), departmentOptions(), employeeOptions()]);
  return (
    <>
      <PageHeader title="Ghi thu/chi" breadcrumbs={[{ label: 'Sổ thu chi', href: '/finance/transactions' }, { label: 'Thêm mới' }]} />
      <Card>
        <EntityForm
          sections={transactionSections({ categories, departments, employees })}
          initialValues={{ transaction_type: 'expense', transaction_date: todayString(), payment_method: 'bank_transfer' }}
          endpoint="/api/finance-transactions"
          method="POST"
          redirectTo="/finance/transactions"
          cancelHref="/finance/transactions"
        />
      </Card>
    </>
  );
}
