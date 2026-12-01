import { redirect } from 'next/navigation';
import { ActionButton, ApprovalButtons } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope } from '@/lib/scope';
import { ApprovalTimeline } from '@/components/approval/ApprovalTimeline';
import { canUserDecide, getApprovalTrail } from '@/services/approval-engine.service';
import { getLeaveRequest } from '@/services/leave-request.service';
import { APPROVAL_STATUS_LABELS, LEAVE_SESSION_LABELS } from '@/types';

export const metadata = { title: 'Chi tiết đơn nghỉ phép' };

export default async function LeaveRequestDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('leave');
  const { id } = await params;
  const req = await findOr404(getLeaveRequest(Number(id)));
  const scope = await getAccessScope(user, 'leave');
  const canApprove = req.status === 'pending' && (await canUserDecide(user, 'leave', req.id));
  if (!inScope(scope, req.employee_id) && !canApprove) redirect('/forbidden');
  const trail = await getApprovalTrail('leave', req.id);
  const isManager = can(user.role, 'leave', 'manage');
  const isOwner = req.employee_id === user.employee_id;
  const canCancel =
    req.status === 'pending' ? isOwner || isManager : req.status === 'approved' && (isManager || (isOwner && req.start_date > todayString()));

  return (
    <>
      <PageHeader
        title={`Đơn nghỉ phép #${req.id}`}
        description={`${req.employee_name} (${req.employee_code})`}
        breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: `#${req.id}` }]}
        actions={
          <>
            {canApprove && <ApprovalButtons endpoint={`/api/leave-requests/${req.id}/approve`} />}
            {canCancel && (
              <ActionButton endpoint={`/api/leave-requests/${req.id}/cancel`} confirmMessage="Hủy đơn nghỉ phép này?" size="md">
                Hủy đơn
              </ActionButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <DescriptionList
          items={[
            { label: 'Nhân viên', value: `${req.employee_name} (${req.employee_code})` },
            { label: 'Phòng ban', value: req.department_name },
            { label: 'Loại nghỉ phép', value: req.leave_type_name },
            { label: 'Số ngày nghỉ', value: <strong>{req.total_days}</strong> },
            { label: 'Từ ngày', value: `${formatDate(req.start_date)} (${LEAVE_SESSION_LABELS[req.start_session]})` },
            { label: 'Đến ngày', value: `${formatDate(req.end_date)} (${LEAVE_SESSION_LABELS[req.end_session]})` },
            { label: 'Người nhận bàn giao', value: req.handover_name },
            {
              label: 'Giấy tờ đính kèm',
              value: req.attachment_url ? (
                <a href={req.attachment_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                  Xem file
                </a>
              ) : null,
            },
            { label: 'Lý do', value: req.reason, full: true },
            { label: 'Trạng thái', value: <StatusBadge value={req.status} labels={APPROVAL_STATUS_LABELS} /> },
            { label: 'Ngày gửi', value: formatDateTime(req.created_at) },
            { label: 'Người duyệt', value: req.approver_name },
            { label: 'Thời gian duyệt', value: formatDateTime(req.approved_at) },
            ...(req.reject_reason ? [{ label: 'Lý do từ chối', value: req.reject_reason, full: true }] : []),
          ]}
        />
      </Card>
      <ApprovalTimeline trail={trail} />
      </div>
    </>
  );
}
