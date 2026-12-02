import { ApprovalTimeline } from '@/components/approval/ApprovalTimeline';
import { ApprovalButtons } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { canUserDecide, getApprovalTrail } from '@/services/approval-engine.service';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ModalForm } from '@/components/ui/ModalForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatDateTime, label } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getExpenseClaim, getExpenseClaimById } from '@/services/expense-claim.service';
import { CLAIM_PAYMENT_METHOD_LABELS, EXPENSE_CLAIM_STATUS_LABELS } from '@/types';
import { payClaimSections } from '../../form-config';

export const metadata = { title: 'Chi tiết đề nghị thanh toán' };

export default async function ExpenseClaimDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('finance');
  const { id } = await params;
  const canDecide = await canUserDecide(user, 'expense_claim', Number(id)).catch(() => false);
  // Nguoi duyet theo luong (vd uy quyen) co the nam ngoai pham vi module van xem duoc don can duyet
  const claim = await findOr404(canDecide ? getExpenseClaimById(Number(id)) : getExpenseClaim(Number(id), user));
  const trail = await getApprovalTrail('expense_claim', claim.id);
  const canManage = can(user.role, 'finance', 'manage');
  const own = claim.employee_id === user.employee_id;

  return (
    <>
      <PageHeader
        title={claim.title}
        description={`Số đề nghị: ${claim.claim_no}`}
        breadcrumbs={[{ label: 'Đề nghị thanh toán', href: '/finance/expense-claims' }, { label: claim.claim_no }]}
        actions={
          <>
            {claim.status === 'pending' && canDecide && <ApprovalButtons endpoint={`/api/expense-claims/${claim.id}/approve`} />}
            {claim.status === 'approved' && canManage && (
              <ModalForm
                triggerLabel="Ghi nhận thanh toán"
                triggerVariant="success"
                title="Ghi nhận thanh toán"
                description={`${claim.claim_no} · ${formatCurrency(claim.amount)} · ${claim.employee_name}`}
                size="md"
                sections={payClaimSections()}
                initialValues={{ payment_method: 'bank_transfer' }}
                endpoint={`/api/expense-claims/${claim.id}/pay`}
                method="POST"
                submitLabel="Xác nhận đã thanh toán"
              />
            )}
            {claim.status === 'pending' && (own || canManage) && (
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  {
                    kind: 'delete',
                    endpoint: `/api/expense-claims/${claim.id}`,
                    redirectTo: '/finance/expense-claims',
                    confirmTitle: 'Xóa đề nghị thanh toán',
                    confirmMessage: `Đề nghị thanh toán ${claim.claim_no} (${formatCurrency(claim.amount)}) sẽ bị xóa vĩnh viễn và rút khỏi quy trình duyệt. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Thông tin đề nghị" className="lg:col-span-2">
          <DescriptionList
            items={[
              { label: 'Nhân viên', value: `${claim.employee_name} (${claim.employee_code})` },
              { label: 'Phòng ban', value: claim.department_name },
              { label: 'Danh mục', value: claim.category_name },
              { label: 'Ngày phát sinh', value: formatDate(claim.expense_date) },
              { label: 'Số tiền', value: <span className="text-lg font-semibold">{formatCurrency(claim.amount)}</span> },
              { label: 'Trạng thái', value: <StatusBadge value={claim.status} labels={EXPENSE_CLAIM_STATUS_LABELS} /> },
              {
                label: 'Chứng từ',
                value: claim.receipt_url ? (
                  <a href={claim.receipt_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                    Xem hóa đơn / chứng từ
                  </a>
                ) : null,
              },
              { label: 'Ngày tạo', value: formatDateTime(claim.created_at) },
              { label: 'Diễn giải', value: claim.description, full: true },
            ]}
          />
        </Card>
        <div className="space-y-6">
          <Card title="Phê duyệt">
            <DescriptionList
              columns={2}
              items={[
                { label: 'Người duyệt', value: claim.approver_name },
                { label: 'Thời gian duyệt', value: formatDateTime(claim.approved_at) },
                { label: 'Lý do từ chối', value: claim.reject_reason, full: true },
                { label: 'Hình thức thanh toán', value: label(CLAIM_PAYMENT_METHOD_LABELS, claim.payment_method) },
                { label: 'Ngày thanh toán', value: formatDateTime(claim.paid_at) },
              ]}
            />
          </Card>
          <ApprovalTimeline trail={trail} />
        </div>
      </div>
    </>
  );
}
