import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listContracts } from '@/services/contract.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { CONTRACT_STATUS_LABELS, CONTRACT_TYPE_LABELS } from '@/types';
import { EmployeeHeader } from '../EmployeeHeader';

export default async function EmployeeContractsPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canViewContracts = can(user.role, 'contracts');
  const canManage = can(user.role, 'contracts', 'manage');
  const contracts = canViewContracts ? (await listContracts({ employee_id: e.id }, 1, 100)).items : [];

  return (
    <>
      <EmployeeHeader employee={e} active="contracts" canManage={can(user.role, 'employees', 'manage')} />
      <Card
        title="Hợp đồng lao động"
        flush
        actions={canManage && <LinkButton href={`/contracts/new?employee_id=${e.id}`} size="sm">+ Tạo hợp đồng</LinkButton>}
      >
        {canViewContracts ? (
          <DataTable
            rows={contracts}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'contract_no',
                header: 'Số HĐ',
                render: (r) => (
                  <Link className="font-medium text-brand-700 hover:underline" href={`/contracts/${r.id}`}>
                    {r.contract_no}
                  </Link>
                ),
              },
              { key: 'contract_type', header: 'Loại', render: (r) => CONTRACT_TYPE_LABELS[r.contract_type] },
              { key: 'start_date', header: 'Từ ngày', render: (r) => formatDate(r.start_date) },
              { key: 'end_date', header: 'Đến ngày', render: (r) => (r.end_date ? formatDate(r.end_date) : 'Không thời hạn') },
              { key: 'base_salary', header: 'Lương', align: 'right', render: (r) => formatCurrency(r.base_salary) },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={CONTRACT_STATUS_LABELS} /> },
            ]}
          />
        ) : (
          <p className="p-5 text-sm text-slate-500">Bạn không có quyền xem hợp đồng.</p>
        )}
      </Card>
    </>
  );
}
