import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { getContract } from '@/services/contract.service';
import { employeeOptions } from '@/services/lookup.service';
import { contractFormSections } from '../../form-config';

export const metadata = { title: 'Sửa hợp đồng' };

export default async function EditContractPage({ params }: { params: PageParams }) {
  await requirePageAccess('contracts', 'manage');
  const { id } = await params;
  const contract = await findOr404(getContract(Number(id)));
  const employees = await employeeOptions({ includeInactive: true });
  return (
    <>
      <PageHeader
        title={`Sửa hợp đồng ${contract.contract_no}`}
        breadcrumbs={[{ label: 'Hợp đồng', href: '/contracts' }, { label: contract.contract_no, href: `/contracts/${id}` }, { label: 'Sửa' }]}
      />
      <Card>
        <EntityForm
          sections={contractFormSections(employees, employees, true)}
          initialValues={contract as unknown as Record<string, unknown>}
          extraValues={{ employee_id: contract.employee_id }}
          endpoint={`/api/contracts/${id}`}
          method="PUT"
          redirectTo={`/contracts/${id}`}
          cancelHref={`/contracts/${id}`}
        />
      </Card>
    </>
  );
}
