import Link from 'next/link';
import { ActionButton, DeleteButton } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getContract } from '@/services/contract.service';
import { CONTRACT_STATUS_LABELS, CONTRACT_TYPE_LABELS } from '@/types';
import { PrintButton } from './PrintButton';

export default async function ContractDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('contracts');
  const { id } = await params;
  const c = await findOr404(getContract(Number(id)));
  const canManage = can(user.role, 'contracts', 'manage');

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={`Hợp đồng ${c.contract_no}`}
          description={`${CONTRACT_TYPE_LABELS[c.contract_type]} · ${c.employee_name}`}
          breadcrumbs={[{ label: 'Hợp đồng', href: '/contracts' }, { label: c.contract_no }]}
          actions={
            <>
              <PrintButton />
              {canManage && (
                <LinkButton href={`/contracts/documents/new?employee_id=${c.employee_id}&contract_id=${c.id}`} variant="secondary">
                  Tạo văn bản từ mẫu
                </LinkButton>
              )}
              {canManage && (
                <LinkButton href={`/contracts/documents?search=${encodeURIComponent(c.contract_no)}`} variant="ghost">
                  Văn bản liên quan
                </LinkButton>
              )}
              {canManage && c.status !== 'terminated' && (
                <LinkButton href={`/contracts/${c.id}/edit`} variant="secondary">
                  Sửa
                </LinkButton>
              )}
              {canManage && c.status === 'active' && (
                <ActionButton
                  endpoint={`/api/contracts/${c.id}/terminate`}
                  variant="danger"
                  size="md"
                  promptMessage="Lý do chấm dứt hợp đồng:"
                  promptField="termination_reason"
                  promptRequired
                >
                  Chấm dứt HĐ
                </ActionButton>
              )}
              {canManage && c.status === 'draft' && <DeleteButton endpoint={`/api/contracts/${c.id}`} redirectTo="/contracts" />}
            </>
          }
        />
      </div>
      <Card>
        <div className="mb-6 text-center">
          <p className="text-xs tracking-wide text-slate-500 uppercase">Cộng hòa xã hội chủ nghĩa Việt Nam</p>
          <p className="text-xs text-slate-500">Độc lập - Tự do - Hạnh phúc</p>
          <h2 className="mt-4 text-xl font-bold uppercase">Hợp đồng lao động</h2>
          <p className="text-sm text-slate-600">Số: {c.contract_no}</p>
          <div className="mt-2">
            <StatusBadge value={c.status} labels={CONTRACT_STATUS_LABELS} />
          </div>
        </div>
        <DescriptionList
          items={[
            {
              label: 'Người lao động',
              value: (
                <Link href={`/employees/${c.employee_id}`} className="text-brand-700 hover:underline">
                  {c.employee_name} ({c.employee_code})
                </Link>
              ),
            },
            { label: 'Phòng ban', value: c.department_name },
            { label: 'Loại hợp đồng', value: CONTRACT_TYPE_LABELS[c.contract_type] },
            { label: 'Đại diện công ty', value: c.signer_name },
            { label: 'Ngày bắt đầu', value: formatDate(c.start_date) },
            { label: 'Ngày kết thúc', value: c.end_date ? formatDate(c.end_date) : 'Không xác định thời hạn' },
            { label: 'Ngày ký', value: formatDate(c.signed_date) },
            { label: 'Số giờ làm việc/tuần', value: `${c.working_hours_per_week} giờ` },
            { label: 'Lương cơ bản', value: formatCurrency(c.base_salary) },
            { label: 'Lương đóng bảo hiểm', value: formatCurrency(c.insurance_salary ?? c.base_salary) },
            { label: 'Tỷ lệ hưởng lương', value: `${c.salary_rate}%` },
            { label: 'File đính kèm', value: c.file_url ? <a className="text-brand-700 hover:underline" href={c.file_url} target="_blank" rel="noreferrer">Xem file</a> : null },
            { label: 'Mô tả công việc', value: c.job_description, full: true },
            ...(c.status === 'terminated'
              ? [
                  { label: 'Ngày chấm dứt', value: formatDate(c.terminated_date) },
                  { label: 'Lý do chấm dứt', value: c.termination_reason },
                ]
              : []),
            { label: 'Ghi chú', value: c.notes, full: true },
          ]}
        />
        <div className="mt-12 hidden grid-cols-2 text-center text-sm print:grid">
          <div>
            <p className="font-semibold">Người lao động</p>
            <p className="mt-16">{c.employee_name}</p>
          </div>
          <div>
            <p className="font-semibold">Người sử dụng lao động</p>
            <p className="mt-16">{c.signer_name ?? ''}</p>
          </div>
        </div>
      </Card>
    </>
  );
}
