import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { expenseCategoryOptions, getTransaction } from '@/services/finance.service';
import { departmentOptions, employeeOptions } from '@/services/lookup.service';
import { transactionSections } from '../../../form-config';

export const metadata = { title: 'Sửa giao dịch' };

export default async function EditTransactionPage({ params }: { params: PageParams }) {
  await requirePageAccess('finance', 'manage');
  const { id } = await params;
  const tx = await findOr404(getTransaction(Number(id)));
  const breadcrumbs = [{ label: 'Sổ thu chi', href: '/finance/transactions' }, { label: tx.transaction_no }];
  if (tx.reference_type !== 'manual') {
    return (
      <>
        <PageHeader title={`Giao dịch ${tx.transaction_no}`} breadcrumbs={breadcrumbs} />
        <Card>
          <p className="text-sm text-slate-600">
            Giao dịch này được tạo tự động từ nghiệp vụ khác (lương, thanh toán chi phí, tạm ứng) nên không thể chỉnh sửa trực tiếp.
          </p>
        </Card>
      </>
    );
  }
  const [categories, departments, employees] = await Promise.all([
    expenseCategoryOptions(),
    departmentOptions(false),
    employeeOptions({ includeInactive: true }),
  ]);
  return (
    <>
      <PageHeader title={`Sửa giao dịch ${tx.transaction_no}`} breadcrumbs={breadcrumbs} />
      <Card>
        <EntityForm
          sections={transactionSections({ categories, departments, employees })}
          initialValues={tx as unknown as Record<string, unknown>}
          endpoint={`/api/finance-transactions/${id}`}
          method="PUT"
          redirectTo="/finance/transactions"
          cancelHref="/finance/transactions"
        />
      </Card>
    </>
  );
}
