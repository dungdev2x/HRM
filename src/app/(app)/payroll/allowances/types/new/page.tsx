import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { allowanceTypeFormSections } from '../../../form-config';

export const metadata = { title: 'Thêm loại phụ cấp' };

export default async function NewAllowanceTypePage() {
  await requirePageAccess('allowances', 'manage');
  return (
    <>
      <PageHeader
        title="Thêm loại phụ cấp"
        breadcrumbs={[{ label: 'Phụ cấp', href: '/payroll/allowances' }, { label: 'Thêm mới' }]}
      />
      <Card>
        <EntityForm
          sections={allowanceTypeFormSections()}
          initialValues={{ is_active: true, is_taxable: true, calculation_type: 'fixed', default_amount: 0, tax_exempt_limit: 0 }}
          endpoint="/api/allowance-types"
          method="POST"
          redirectTo="/payroll/allowances"
          cancelHref="/payroll/allowances"
        />
      </Card>
    </>
  );
}
